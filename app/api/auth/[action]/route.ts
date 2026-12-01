import { NextResponse, after } from "next/server";
import { checkPassword, claimsOf, createUser, findByEmail, findById, hashPassword, linkToken, sign, signedIn, tooMany, useLink, verifyGoogle, type User } from "@/lib/auth";
import { mailOn, mailUser, sendLink } from "@/lib/mail";
import { welcome } from "@/lib/emailTemplates";
import { d1Run } from "@/lib/d1";
import { turnstileOn, verifyTurnstile } from "@/lib/human";
import { createClient } from "@supabase/supabase-js";
import { publicError } from "@/lib/publicError";

// Rewind's own sign-in (see lib/auth.ts). Errors use the same wording the old sign-in service used, so the sign-in
// screens show the same friendly messages. Every answer that signs someone in carries { session }.
export const dynamic = "force-dynamic";
type B = { email?: string; password?: string; name?: string; captchaToken?: string; redirectTo?: string; lang?: string; shouldCreateUser?: boolean; token?: string; nonce?: string; type?: string; credential?: string; access_token?: string };
// the limits count per clock hour, so the wait is "a while", not seconds
const SLOW = "Too many tries. Please wait a while (up to an hour) and try again.";
const fail = (message: string, status = 400) => NextResponse.json({ error: { message } }, { status, headers: { "cache-control": "no-store" } });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ipOf = (req: Request) => req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
const view = (u: User) => ({ id: u.id, email: u.email, email_confirmed_at: u.email_confirmed_at, created_at: u.created_at, user_metadata: { full_name: u.full_name || undefined, avatar_url: u.avatar_url || undefined }, identities: [{ provider: u.google_sub ? "google" : "email" }] });
async function session(u: User) { const { token, claims } = await sign(u); void signedIn(u.id); return { access_token: token, expires_at: claims.exp, user: view(u) }; }
const ok = async (u: User) => NextResponse.json({ session: await session(u) }, { headers: { "cache-control": "no-store" } });
/** Where an email link should land: a page on this site (the link adds ?rw_auth=…). */
function landing(req: Request, to: string | undefined, token: string, kind: string) {
  const origin = new URL(req.url).origin; let path = "/account";
  try { const u = new URL(to || "/account", origin); if (u.origin === origin) path = u.pathname + u.search; } catch { /* default */ }
  const u = new URL(path, origin); u.searchParams.set("rw_auth", token); u.searchParams.set("rw_type", kind); return u.toString();
}
async function human(req: Request, b: B) {
  if (!turnstileOn()) return true;
  return !!b.captchaToken && (await verifyTurnstile(b.captchaToken, ipOf(req))).ok;
}

export async function POST(req: Request, props: { params: Promise<{ action: string }> }) {
  const params = await props.params;
  const b = ((await req.json().catch(() => ({}))) || {}) as B;const a = params.action;
  const email = String(b.email || "").trim().toLowerCase();
  try {
    switch (a) {
      case "signin": {
        if (!(await human(req, b))) return fail("captcha verification failed");
        if ((await tooMany([`si:ip:${ipOf(req)}`], 30)) || (await tooMany([`si:e:${email}`], 12))) return fail(SLOW, 429);
        const u = await findByEmail(email);
        if (!u || !(await checkPassword(String(b.password || ""), u.password_hash))) return fail("Invalid login credentials");
        if (!u.email_confirmed_at) return fail("Email not confirmed");
        return ok(u);
      }
      case "signup": {
        if (!EMAIL.test(email)) return fail("Unable to validate email address: invalid format");
        if (String(b.password || "").length < 8) return fail("Password should be at least 8 characters");
        if (!(await human(req, b))) return fail("captcha verification failed");
        // per address too: each sign-up mails a link, so nobody can flood someone's inbox from many networks
        if ((await tooMany([`su:ip:${ipOf(req)}`], 10)) || (await tooMany([`su:e:${email}`], 5))) return fail(SLOW, 429);
        if (!mailOn()) return fail("Email sign-up isn't available right now — please continue with Google.");
        const have = await findByEmail(email);
        if (have?.email_confirmed_at) return NextResponse.json({ user: { ...view(have), identities: [] } }); // "already registered", like before
        const u = have || (await createUser({ email, password: String(b.password), full_name: String(b.name || "").trim().slice(0, 80) || null }));
        if (have) await d1Run("UPDATE users SET password_hash = ?, full_name = COALESCE(?, full_name) WHERE id = ?", [await hashPassword(String(b.password)), String(b.name || "").trim() || null, u.id]);
        await sendLink(email, "signup", landing(req, b.redirectTo, await linkToken(u.id, "signup"), "signup"), b.lang);
        return NextResponse.json({ user: view(u) });
      }
      case "magic": case "reset": case "resend": {
        if (!EMAIL.test(email)) return fail("Unable to validate email address: invalid format");
        if (!(await human(req, b))) return fail("captcha verification failed");
        if ((await tooMany([`ml:e:${email}`], 5)) || (await tooMany([`ml:ip:${ipOf(req)}`], 20))) return fail("For security purposes, you can only request this after 60 seconds", 429);
        let u = await findByEmail(email);
        if (a === "magic" && !u && b.shouldCreateUser) u = await createUser({ email });
        if (!u) return NextResponse.json({ ok: true }); // never says whether an address has an account
        const kind = a === "reset" ? "recovery" : a === "resend" && b.type === "signup" ? "signup" : "magic";
        await sendLink(email, kind, landing(req, b.redirectTo, await linkToken(u.id, kind), kind), b.lang);
        return NextResponse.json({ ok: true });
      }
      case "link": { // the student opened an email link
        if (await tooMany([`lk:ip:${ipOf(req)}`], 60)) return fail(SLOW, 429);
        const row = await useLink(String(b.token || "")); if (!row) return fail("This link has expired or was already used. Ask for a new one.", 410);
        let u = await findById(row.user_id); if (!u) return fail("Account not found", 404);
        if (!u.email_confirmed_at) { await d1Run("UPDATE users SET email_confirmed_at = ? WHERE id = ?", [new Date().toISOString(), u.id]); u = (await findById(u.id))!; const id = u.id; after(() => mailUser(id, (name) => welcome({ name }))); } // a new account: welcome
        return NextResponse.json({ session: await session(u), type: row.kind });
      }
      case "google": {
        if (await tooMany([`go:ip:${ipOf(req)}`], 120)) return fail(SLOW, 429);
        const g = await verifyGoogle(String(b.credential || b.token || ""), String(b.nonce || ""));
        let u = await findByEmail(g.email!);
        if (!u) { u = await createUser({ email: g.email!, full_name: g.name || null, avatar_url: g.picture || null, confirmed: true, google_sub: g.sub }); const id = u.id; after(() => mailUser(id, (name) => welcome({ name }))); }
        else {
          await d1Run("UPDATE users SET google_sub = COALESCE(google_sub, ?), email_confirmed_at = COALESCE(email_confirmed_at, ?), full_name = COALESCE(full_name, ?), avatar_url = COALESCE(?, avatar_url) WHERE id = ?",
            [g.sub, new Date().toISOString(), g.name || null, g.picture || null, u.id]);
          u = (await findById(u.id))!;
        }
        return ok(u);
      }
      case "refresh": { const c = await claimsOf(req); if (!c) return fail("Please sign in again.", 401); const u = await findById(c.sub); return u ? ok(u) : fail("Please sign in again.", 401); }
      case "update": { // new password (after a reset link) or a new display name
        const c = await claimsOf(req); if (!c) return fail("Please sign in again.", 401);
        if (await tooMany([`up:u:${c.sub}`], 10)) return fail(SLOW, 429);
        if (b.password !== undefined) { if (String(b.password).length < 8) return fail("Password should be at least 8 characters"); await d1Run("UPDATE users SET password_hash = ? WHERE id = ?", [await hashPassword(String(b.password)), c.sub]); }
        if (b.name !== undefined) await d1Run("UPDATE users SET full_name = ? WHERE id = ?", [String(b.name).trim().slice(0, 80) || null, c.sub]);
        const u = await findById(c.sub); return u ? ok(u) : fail("Please sign in again.", 401);
      }
      // shortcut: the last call to Supabase; remove (and the NEXT_PUBLIC_SUPABASE_* settings) after 31 January 2027, when old sessions are gone
      case "exchange": { // a session from the old sign-in service (Supabase) → a Rewind session, once, so nobody is signed out by the move
        const t = String(b.access_token || ""), rt = String((b as { refresh_token?: string }).refresh_token || ""); if (!t && !rt) return fail("Please sign in again.", 401);
        if (await tooMany([`ex:ip:${ipOf(req)}`], 20)) return fail(SLOW, 429);
        const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
        let id = t ? (await sb.auth.getUser(t)).data.user?.id : undefined;
        if (!id && rt) id = (await sb.auth.refreshSession({ refresh_token: rt })).data.user?.id; // an hour-old session: its refresh token still proves who it is
        if (!id) return fail("Please sign in again.", 401);
        const u = await findById(id); return u ? ok(u) : fail("Please sign in again.", 401);
      }
      default: return fail("Unknown action", 404);
    }
  } catch (e) { return fail(publicError(e, `auth ${a}`), 503); }
}
