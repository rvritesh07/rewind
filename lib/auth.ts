import "server-only";
import bcrypt from "bcryptjs";
import { d1All, d1One, d1Run } from "@/lib/d1";

// Rewind's own sign-in, on Cloudflare D1. Accounts keep the ids they had (so saves, uploads and the team still match),
// passwords keep their bcrypt hashes (so everyone's password still works), and a session is a signed token the
// browser sends as "Authorization: Bearer …" — checking it needs no database read.
export type User = { id: string; email: string; password_hash: string | null; email_confirmed_at: string | null; full_name: string | null; avatar_url: string | null; google_sub: string | null; created_at: string };
export type Claims = { sub: string; email: string; ec: 0 | 1; name?: string; pic?: string; iat: number; exp: number };
const SESSION_DAYS = 30;

// ---- the signing key: made once, kept in D1, never sent anywhere
let secret: CryptoKey | null = null;
async function key() {
  if (secret) return secret;
  let row = await d1One<{ v: string }>("SELECT v FROM auth_keys WHERE k = 'session'");
  if (!row) {
    const v = Buffer.from(crypto.getRandomValues(new Uint8Array(48))).toString("base64url");
    await d1Run("INSERT OR IGNORE INTO auth_keys (k, v) VALUES ('session', ?)", [v]);
    row = await d1One<{ v: string }>("SELECT v FROM auth_keys WHERE k = 'session'");
  }
  if (!row) throw new Error("sign-in key unavailable");
  return (secret = await crypto.subtle.importKey("raw", Buffer.from(row.v, "base64url"), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]));
}
const b64 = (b: ArrayBuffer | Uint8Array | string) => Buffer.from(typeof b === "string" ? b : b instanceof Uint8Array ? b : new Uint8Array(b)).toString("base64url");
export async function sign(u: Pick<User, "id" | "email" | "email_confirmed_at" | "full_name" | "avatar_url">) {
  const now = Math.floor(Date.now() / 1000);
  const c: Claims = { sub: u.id, email: u.email, ec: u.email_confirmed_at ? 1 : 0, ...(u.full_name ? { name: u.full_name } : {}), ...(u.avatar_url ? { pic: u.avatar_url } : {}), iat: now, exp: now + SESSION_DAYS * 86400 };
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" })), body = b64(JSON.stringify(c));
  const sig = await crypto.subtle.sign("HMAC", await key(), new TextEncoder().encode(`${head}.${body}`));
  return { token: `${head}.${body}.${b64(sig)}`, claims: c };
}
export async function verify(token: string): Promise<Claims | null> {
  const [h, b, s] = token.split("."); if (!h || !b || !s) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await key(), Buffer.from(s, "base64url"), new TextEncoder().encode(`${h}.${b}`));
    if (!ok) return null;
    const c = JSON.parse(Buffer.from(b, "base64url").toString()) as Claims;
    return c.exp > Date.now() / 1000 ? c : null;
  } catch { return null; }
}
/** A short signature made with the sign-in key (for small signed cookies like Plus). */
export async function macOf(s: string) { return b64(await crypto.subtle.sign("HMAC", await key(), new TextEncoder().encode(s))); }
export async function claimsOf(req: Request) { const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""); return t ? verify(t) : null; }

// ---- accounts
export const findByEmail = (email: string) => d1One<User>("SELECT * FROM users WHERE email = ?", [email.trim().toLowerCase()]);
export const findById = (id: string) => d1One<User>("SELECT * FROM users WHERE id = ?", [id]);
export const hashPassword = (p: string) => bcrypt.hash(p, 10);
export const checkPassword = (p: string, h: string | null) => (h ? bcrypt.compare(p, h.replace(/^\$2y\$/, "$2a$")) : Promise.resolve(false));
export async function createUser(u: { email: string; password?: string; full_name?: string | null; avatar_url?: string | null; confirmed?: boolean; google_sub?: string | null }) {
  const id = crypto.randomUUID(); const now = new Date().toISOString();
  await d1Run("INSERT INTO users (id, email, password_hash, email_confirmed_at, full_name, avatar_url, google_sub, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [id, u.email.trim().toLowerCase(), u.password ? await hashPassword(u.password) : null, u.confirmed ? now : null, u.full_name || null, u.avatar_url || null, u.google_sub || null, now]);
  return (await findById(id))!;
}
export const signedIn = (id: string) => d1Run("UPDATE users SET last_sign_in_at = ? WHERE id = ?", [new Date().toISOString(), id]).catch(() => {});

// ---- one-time email links (confirm, sign-in link, password reset): only a hash is stored; good for 1 hour
const hashHex = async (t: string) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))).toString("hex");
export async function linkToken(userId: string, kind: "signup" | "magic" | "recovery") {
  const t = b64(crypto.getRandomValues(new Uint8Array(32)));
  await d1Run("INSERT INTO auth_links (hash, user_id, kind, expires_at) VALUES (?, ?, ?, ?)", [await hashHex(t), userId, kind, new Date(Date.now() + 3600_000).toISOString()]);
  return t;
}
export async function useLink(t: string) {
  const h = await hashHex(t);
  const r = await d1All<{ user_id: string; kind: string; expires_at: string }>("DELETE FROM auth_links WHERE hash = ? RETURNING user_id, kind, expires_at", [h]);
  const row = r[0]; if (!row || row.expires_at < new Date().toISOString()) return null;
  return row;
}

// ---- Google: check the ID token Google's button gave the browser (signature, audience, expiry, nonce)
type Jwk = JsonWebKey & { kid: string };
let jwks: { at: number; keys: Jwk[] } | null = null;
async function googleKeys() {
  if (jwks && Date.now() - jwks.at < 3600_000) return jwks.keys;
  const r = await fetch("https://www.googleapis.com/oauth2/v3/certs", { cache: "no-store" }); const j = (await r.json()) as { keys: Jwk[] };
  jwks = { at: Date.now(), keys: j.keys }; return j.keys;
}
export async function verifyGoogle(idToken: string, rawNonce: string) {
  const [h, b, s] = idToken.split("."); if (!h || !b || !s) throw new Error("Bad Google token");
  const head = JSON.parse(Buffer.from(h, "base64url").toString()) as { kid: string; alg: string };
  const k = (await googleKeys()).find((x) => x.kid === head.kid); if (!k || head.alg !== "RS256") throw new Error("Bad Google token");
  const pub = await crypto.subtle.importKey("jwk", k, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pub, Buffer.from(s, "base64url"), new TextEncoder().encode(`${h}.${b}`)))) throw new Error("Bad Google token");
  const c = JSON.parse(Buffer.from(b, "base64url").toString()) as { iss: string; aud: string; exp: number; sub: string; email?: string; email_verified?: boolean; name?: string; picture?: string; nonce?: string };
  if (!["accounts.google.com", "https://accounts.google.com"].includes(c.iss) || c.aud !== process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || c.exp < Date.now() / 1000) throw new Error("Google sign-in expired — try again.");
  if (!c.nonce || c.nonce !== (await hashHex(rawNonce))) throw new Error("Google sign-in didn't match this page — try again.");
  if (!c.email || !c.email_verified) throw new Error("Your Google account's email isn't verified.");
  return c;
}

// ---- who may send email links: a few per address per hour, more per network
export async function tooMany(keys: string[], max: number) {
  const bucket = new Date().toISOString().slice(0, 13); // this hour
  const rows = await d1All<{ n: number }>(`INSERT INTO auth_rate (k, bucket, n) VALUES ${keys.map(() => "(?, ?, 1)").join(",")} ON CONFLICT (k, bucket) DO UPDATE SET n = n + 1 RETURNING n`, keys.flatMap((k) => [k, bucket])).catch(() => []);
  return rows.some((r) => r.n > max);
}
