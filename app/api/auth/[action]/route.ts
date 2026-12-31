import { NextResponse, after } from "next/server";
import { checkPassword, claimsOf, pwMark, verify, createUser, dropCodes, emailCode, findByEmail, findById, hashPassword, sign, signedIn, tooMany, useCode, useLink, verifyGoogle, type CodeKind, type User } from "@/lib/auth";
import { mailOn, mailUser, sendCode } from "@/lib/mail";
import { passwordChanged, welcome } from "@/lib/emailTemplates";
import { d1Run } from "@/lib/d1";
import { ipOf, turnstileOn, verifyTurnstile } from "@/lib/human";
import { publicError } from "@/lib/publicError";
import { banOf, Banned } from "@/lib/bans";

// Rewind's own sign-in (see lib/auth.ts). Errors use the same wording the old sign-in service used, so the sign-in
// screens show the same friendly messages. Every answer that signs someone in carries { session }.
export const dynamic = "force-dynamic";
type B = { email?: string; password?: string; name?: string; captchaToken?: string; redirectTo?: string; lang?: string; shouldCreateUser?: boolean; token?: string; code?: string; nonce?: string; type?: string; credential?: string; access_token?: string };
// the limits count per clock hour, so the wait is "a while", not seconds
const SLOW = "Too many tries. Please wait a while (up to an hour) and try again.";
const fail = (message: string, status = 400) => NextResponse.json({ error: { message } }, { status, headers: { "cache-control": "no-store" } });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const view = (u: User) => ({ id: u.id, email: u.email, email_confirmed_at: u.email_confirmed_at, created_at: u.created_at, user_metadata: { full_name: u.full_name || undefined, avatar_url: u.avatar_url || undefined }, identities: [{ provider: u.google_sub ? "google" : "email" }] });
async function session(u: User) { const until = await banOf(u.id); if (until) throw new Banned(until); const { token, claims } = await sign(u); void signedIn(u.id); return { access_token: token, expires_at: claims.exp, user: view(u) }; }
// a suspended account: the browser shows only the suspended screen (components/Suspended.tsx) until `banned`
const suspended = (e: Banned) => NextResponse.json({ error: { message: e.message, banned: e.until } }, { status: 403, headers: { "cache-control": "no-store" } });
// caught here, not only below: the cases `return ok(u)` without await, so the outer catch never sees its errors
const ok = async (u: User) => {
  try { return NextResponse.json({ session: await session(u) }, { headers: { "cache-control": "no-store" } }); }
  catch (e) { if (e instanceof Banned) return suspended(e); throw e; }
};
/** A code or link proved the email is theirs: confirm it (a new account also gets its welcome email). Anyone can sign up
 *  with someone else's address and a password of their own, so unless this is that sign-up's own code, the password an
 *  unconfirmed account carries is dropped (the owner can set one later with "forgot password"). */
async function confirmed(u: User, keepPassword = false) {
  if (u.email_confirmed_at) return u;
  await d1Run(`UPDATE users SET email_confirmed_at = ?${keepPassword ? "" : ", password_hash = NULL"} WHERE id = ?`, [new Date().toISOString(), u.id]);
  const id = u.id; after(() => mailUser(id, (name) => welcome({ name })));
  return (await findById(u.id))!;
}
/** Before any email with a code goes out: one a minute and 5 an hour (10 a day) per address, 20 an hour (50 a day) per
 *  network, and 5,000 a day for the whole site (a flood can't run up the email bill or hurt our sending name).
 *  Returns the message to show, or "" when it may go. */
async function codeLimit(req: Request, email: string) {
  const ip = ipOf(req);
  if (await tooMany([`cd:e:${email}`], 1, "minute")) return "Please wait a minute before asking for another code.";
  if ((await tooMany([`ml:e:${email}`], 5)) || (await tooMany([`ml:ip:${ip}`], 20))) return SLOW;
  if ((await tooMany([`md:e:${email}`], 10, "day")) || (await tooMany([`md:ip:${ip}`], 50, "day")) || (await tooMany(["md:all"], 5000, "day"))) return "Too many codes today. Please try again tomorrow, or continue with Google.";
  return "";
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
        if (!u.email_confirmed_at) { // the right password, but the email was never confirmed: send a code to finish that
          if (mailOn() && !(await codeLimit(req, email))) await sendCode(email, "signup", await emailCode(u.id, "signup"), b.lang);
          return fail("Email not confirmed");
        }
        return ok(u);
      }
      case "signup": {
        if (!EMAIL.test(email)) return fail("Unable to validate email address: invalid format");
        if (String(b.password || "").length < 8) return fail("Password should be at least 8 characters");
        if (!(await human(req, b))) return fail("captcha verification failed");
        // per address too: each sign-up mails a link, so nobody can flood someone's inbox from many networks
        if ((await tooMany([`su:ip:${ipOf(req)}`], 10)) || (await tooMany([`su:e:${email}`], 5))) return fail(SLOW, 429);
        if (!mailOn()) return fail("Email sign-up isn't available right now — please continue with Google.");
        { const slow = await codeLimit(req, email); if (slow) return fail(slow, 429); }
        const have = await findByEmail(email);
        if (have?.email_confirmed_at) return NextResponse.json({ user: { ...view(have), identities: [] } }); // "already registered", like before
        const u = have || (await createUser({ email, password: String(b.password), full_name: String(b.name || "").trim().slice(0, 80) || null }));
        if (have) await d1Run("UPDATE users SET password_hash = ?, full_name = COALESCE(?, full_name) WHERE id = ?", [await hashPassword(String(b.password)), String(b.name || "").trim() || null, u.id]);
        await sendCode(email, "signup", await emailCode(u.id, "signup"), b.lang);
        return NextResponse.json({ user: view(u) });
      }
      case "magic": case "reset": case "resend": {
        if (!EMAIL.test(email)) return fail("Unable to validate email address: invalid format");
        if (!(await human(req, b))) return fail("captcha verification failed");
        { const slow = await codeLimit(req, email); if (slow) return fail(slow, 429); }
        let u = await findByEmail(email);
        if (a === "magic" && !u && b.shouldCreateUser) u = await createUser({ email });
        if (!u) return NextResponse.json({ ok: true }); // never says whether an address has an account
        const kind: CodeKind = a === "reset" || (a === "resend" && b.type === "recovery") ? "recovery" : a === "resend" && b.type === "signup" ? "signup" : "magic";
        await sendCode(email, kind, await emailCode(u.id, kind), b.lang);
        return NextResponse.json({ ok: true });
      }
      case "verify": { // the 6-digit code from the email
        const kind: CodeKind = b.type === "signup" || b.type === "recovery" ? b.type : "magic";
        if (!EMAIL.test(email)) return fail("Invalid code");
        if (await tooMany([`cv:ip:${ipOf(req)}`], 60)) return fail(SLOW, 429);
        const u0 = await findByEmail(email); if (!u0) return fail("Invalid code");
        // 6 tries an hour and 20 a day per account (a million codes): past that, this code is cancelled
        if ((await tooMany([`cv:u:${u0.id}`], 6)) || (await tooMany([`cv:d:${u0.id}`], 20, "day"))) { await dropCodes(u0.id, kind); return fail("Too many wrong codes. Please wait a while (up to an hour), then ask for a new one.", 429); }
        const r = await useCode(u0.id, kind, String(b.code || "").replace(/\D/g, ""));
        if (r === "expired") return fail("Code expired", 410);
        if (r === "wrong") return fail("Invalid code");
        return NextResponse.json({ session: await session(await confirmed(u0, kind === "signup")), type: kind }, { headers: { "cache-control": "no-store" } });
      }
      // shortcut: links mailed before codes replaced them still work for their hour; remove this case after 9 December 2026
      case "link": { // the student opened an email link
        if (await tooMany([`lk:ip:${ipOf(req)}`], 60)) return fail(SLOW, 429);
        const row = await useLink(String(b.token || "")); if (!row) return fail("This link has expired or was already used. Ask for a new one.", 410);
        const u = await findById(row.user_id); if (!u) return fail("Account not found", 404);
        return NextResponse.json({ session: await session(await confirmed(u, row.kind === "signup")), type: row.kind });
      }
      case "google": {
        if (await tooMany([`go:ip:${ipOf(req)}`], 120)) return fail(SLOW, 429);
        const g = await verifyGoogle(String(b.credential || b.token || ""), String(b.nonce || ""));
        let u = await findByEmail(g.email!);
        if (!u) { u = await createUser({ email: g.email!, full_name: g.name || null, avatar_url: g.picture || null, confirmed: true, google_sub: g.sub }); const id = u.id; after(() => mailUser(id, (name) => welcome({ name }))); }
        else {
          // never confirmed before: a password on it was set by whoever signed up with this address, maybe not its owner
          await d1Run("UPDATE users SET password_hash = CASE WHEN email_confirmed_at IS NULL THEN NULL ELSE password_hash END, google_sub = COALESCE(google_sub, ?), email_confirmed_at = COALESCE(email_confirmed_at, ?), full_name = COALESCE(full_name, ?), avatar_url = COALESCE(?, avatar_url) WHERE id = ?",
            [g.sub, new Date().toISOString(), g.name || null, g.picture || null, u.id]);
          u = (await findById(u.id))!;
        }
        return ok(u);
      }
      case "refresh": { const c = await verify((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")); /* not claimsOf: a suspended student is told why */ if (!c) return fail("Please sign in again.", 401); const u = await findById(c.sub);
        // the password changed since this session began (a reset, "change password", or a stranger's dropped): sign in again.
        // shortcut: sessions made before the mark existed (no pw) still renew; drop the "c.pw &&" after 8 January 2027
        if (u && c.pw && c.pw !== (await pwMark(u.password_hash))) return fail("Please sign in again.", 401);
        return u ? ok(u) : fail("Please sign in again.", 401); }
      case "update": { // new password (after a reset link) or a new display name
        const c = await claimsOf(req); if (!c) return fail("Please sign in again.", 401);
        if (await tooMany([`up:u:${c.sub}`], 10)) return fail(SLOW, 429);
        if (b.password !== undefined) { if (String(b.password).length < 8) return fail("Password should be at least 8 characters"); await d1Run("UPDATE users SET password_hash = ? WHERE id = ?", [await hashPassword(String(b.password)), c.sub]); const id = c.sub; after(() => mailUser(id, (name) => passwordChanged({ name, at: Date.now() }))); }
        if (b.name !== undefined) await d1Run("UPDATE users SET full_name = ? WHERE id = ?", [String(b.name).trim().slice(0, 80) || null, c.sub]);
        const u = await findById(c.sub); return u ? ok(u) : fail("Please sign in again.", 401);
      }
      // shortcut: the last call to Supabase; remove (and the NEXT_PUBLIC_SUPABASE_* settings) after 31 January 2027, when old sessions are gone
      case "exchange": { // a session from the old sign-in service (Supabase) → a Rewind session, once, so nobody is signed out by the move
        const t = String(b.access_token || ""), rt = String((b as { refresh_token?: string }).refresh_token || ""); if (!t && !rt) return fail("Please sign in again.", 401);
        if (await tooMany([`ex:ip:${ipOf(req)}`], 20)) return fail(SLOW, 429);
        const old = (path: string, init: RequestInit = {}) => fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/${path}`, { ...init, headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, "content-type": "application/json", ...init.headers }, signal: AbortSignal.timeout(8000) })
          .then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ id?: string; user?: { id?: string } } | null>;
        let id = t ? (await old("user", { headers: { authorization: `Bearer ${t}` } }))?.id : undefined;
        if (!id && rt) id = (await old("token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: rt }) }))?.user?.id; // an hour-old session: its refresh token still proves who it is
        if (!id) return fail("Please sign in again.", 401);
        const u = await findById(id); return u ? ok(u) : fail("Please sign in again.", 401);
      }
      case "check": { // is this session's account suspended? (the browser asks now and then: lib/authClient). One cached key read.
        const c = await verify((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")); if (!c) return fail("Please sign in again.", 401);
        const until = await banOf(c.sub); if (until) throw new Banned(until);
        return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } }); }
      default: return fail("Unknown action", 404);
    }
  } catch (e) {
    if (e instanceof Banned) return suspended(e);
    return fail(publicError(e, `auth ${a}`), 503);
  }
}
