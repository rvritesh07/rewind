import "server-only";
import { SITE } from "@/lib/site";
import { d1All, d1Run } from "@/lib/d1";
import { macOf } from "@/lib/auth";
import { same } from "@/lib/plusSign";
import { codeEmail, renderEmail, renderText, type Email } from "@/lib/emailTemplates";

// Rewind's emails to students (sign-in codes, Plus, papers; designs in lib/emailTemplates). They go out through Cloudflare
// Email Sending (the EMAIL binding, wrangler.jsonc); if that refuses or isn't there (the heavy container, a daily cap),
// the same email goes through Brevo (BREVO_API_KEY). MAIL_FROM is the sender; with no way to send, sign-in says so.
let cfLast = ""; // why Cloudflare last refused an email (shown by /api/status), so a fallback to Brevo is visible
type Mailer = { send(m: object): Promise<{ messageId: string }> };
const cfMail = () => (globalThis as unknown as Record<symbol, { env?: { EMAIL?: Mailer } } | undefined>)[Symbol.for("__cloudflare-context__")]?.env?.EMAIL;
/** For the health check: which way email would go out now, and (send: true) whether Cloudflare takes a test email. */
export async function mailProbe(send = false) {
  const cf = cfMail(); if (!cf) return process.env.BREVO_API_KEY ? "brevo only (no Cloudflare binding)" : "none";
  if (!send && !process.env.BREVO_API_KEY) return "cloudflare, no backup"; // sign-in codes stop when Cloudflare's daily limit is used up
  if (!send) return cfLast ? `cloudflare (last refusal: ${cfLast})` : "cloudflare";
  try { const r = await cf.send({ to: SITE.email, from: { email: process.env.MAIL_FROM!, name: "Rewind check" }, subject: "Rewind email check", text: "Cloudflare Email Sending works." }); return `cloudflare sent ${r.messageId}`; }
  catch (e) { throw new Error(`cloudflare refused: ${(e as { code?: string }).code || (e as Error).message}`); }
}
export const mailOn = () => Boolean(process.env.MAIL_FROM && (cfMail() || process.env.BREVO_API_KEY));


/** Sends one of Rewind's emails (lib/emailTemplates) through Brevo, as HTML with a plain-text copy. */
// ---- unsubscribe: a signed link per address. Updates (reminders, paper news, welcome) stop; receipts and sign-in
// emails ("essential") still go, as they must. Gmail and Apple Mail also get a one-click unsubscribe header.
export const OPT = "CREATE TABLE IF NOT EXISTS mail_optout (email TEXT PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP)";
const b64u = (s: string) => Buffer.from(s).toString("base64url");
export async function unsubLinks(email: string) {
  const e = email.trim().toLowerCase(), q = `e=${b64u(e)}&t=${await macOf(`unsub:${e}`)}`;
  return { page: `${SITE.url}/unsubscribe?${q}`, oneClick: `${SITE.url}/api/unsubscribe?${q}` };
}
/** The address behind an unsubscribe link, if the link is genuine. */
export async function unsubWho(e: string | null, t: string | null): Promise<string | null> {
  if (!e || !t) return null;
  const email = Buffer.from(e, "base64url").toString().trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return same(t, await macOf(`unsub:${email}`)) ? email : null;
}
export async function setOptOut(email: string, out: boolean) {
  await d1Run(OPT);
  await d1Run(out ? "INSERT INTO mail_optout (email) VALUES (?) ON CONFLICT DO NOTHING" : "DELETE FROM mail_optout WHERE email = ?", [email.trim().toLowerCase()]);
}
export async function optedOut(email: string) {
  try { return (await d1All("SELECT 1 FROM mail_optout WHERE email = ?", [email.trim().toLowerCase()])).length > 0; }
  catch { return false; } // no table yet: nobody has unsubscribed
}

// Returns what happened, so a caller that cares (the weekly digest's test run) can say why nothing arrived.
// bulk (the two weekly emails, festivals): comes from marketing@, and never falls back to Brevo, whose small daily allowance is kept for sign-in codes.
export async function sendEmail(to: string, e: Email, bulk = false, replyTo: string = SITE.support): Promise<"sent" | "opted-out" | "suppressed"> {
  if (!mailOn()) throw new Error("Email isn't set up.");
  if (e.kind === "update" && (await optedOut(to))) return "opted-out"; // they asked not to get these
  const u = await unsubLinks(to), name = SITE.name || "Rewind";
  const html = renderEmail(e, SITE.url, u.page), text = renderText(e, u.page);
  const headers: Record<string, string> = { "List-Unsubscribe": `<${u.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  // The code, stated plainly to the mail client as well as to the student. Gmail works the code out of the body on
  // its own today (that is where its "Copy code" card comes from), but this header is the way it is being
  // standardised — draft-goto-otp-token, written at Google — so a client that starts reading it finds it here.
  if (e.code) headers["OTP-Token"] = `"${e.code.value}"; origin="${SITE.url.replace(/\/$/, "")}"`;
  const cf = cfMail();
  if (cf) {
    try { await cf.send({ to, from: { email: bulk ? SITE.marketing : process.env.MAIL_FROM!, name }, replyTo: { email: replyTo, name }, subject: e.subject, html, text, headers }); return "sent"; }
    catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "E_RECIPIENT_SUPPRESSED") return "suppressed"; // this address bounced or marked us as spam: don't push it through another door
      console.error("cf mail", code || (err as Error).message); cfLast = `${code || ""} ${(err as Error).message || ""}`.trim().slice(0, 160);
      if (bulk) throw new Error(cfLast);
      if (!process.env.BREVO_API_KEY) throw new Error("We couldn't send the email. Please try again in a minute.");
    }
  }
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name, email: process.env.MAIL_FROM }, replyTo: { email: replyTo, name },
      to: [{ email: to }], subject: e.subject, htmlContent: html, textContent: text, headers }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) { console.error("brevo", r.status, (await r.text()).slice(0, 200)); throw new Error("We couldn't send the email. Please try again in a minute."); }
  return "sent";
}

/** An email to a student by account id. Never throws: an email that can't go out must not break what triggered it. */
export async function mailUser(uid: string | null | undefined, make: (name: string | null) => Email): Promise<string> {
  if (!uid) return "no-account";
  if (!mailOn()) return "mail-not-set-up";
  try {
    const { findById } = await import("@/lib/auth");
    const u = await findById(uid); if (!u?.email) return "no-address";
    return await sendEmail(u.email, make(u.full_name));
  } catch (e) { console.error("mail", (e as Error).message); return `failed: ${(e as Error).message}`; }
}

/** A 6-digit code for signing up, signing in or resetting a password (lib/auth emailCode). */
export async function sendCode(to: string, kind: "signup" | "magic" | "recovery" | "admin", code: string, lang = "en") {
  if (!mailOn()) throw new Error("Email sign-in isn't available right now — please continue with Google.");
  await sendEmail(to, codeEmail({ kind, code, hi: lang === "hi" }));
}

/** True the first time this student is about to get `what` (kept in the send log), false after that. */
export const once = async (what: string, uid: string) => (await d1All("INSERT INTO announcement_log (announcement_id, user_id) SELECT ?, id FROM users WHERE id = ? ON CONFLICT DO NOTHING RETURNING user_id", [what, uid])).length > 0;
