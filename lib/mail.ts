import "server-only";
import { SITE } from "@/lib/site";
import { d1All, d1Run } from "@/lib/d1";
import { macOf } from "@/lib/auth";
import { same } from "@/lib/plusSign";
import { codeEmail, renderEmail, renderText, type Email } from "@/lib/emailTemplates";

// Rewind's emails to students (sign-in links, Plus, papers; designs in lib/emailTemplates) through Brevo. Needs BREVO_API_KEY and
// MAIL_FROM (an address verified in Brevo) in Vercel's settings; without them email sign-in steps say so plainly.
export const mailOn = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);


/** Sends one of Rewind's emails (lib/emailTemplates) through Brevo, as HTML with a plain-text copy. */
// ---- unsubscribe: a signed link per address. Updates (reminders, paper news, welcome) stop; receipts and sign-in
// emails ("essential") still go, as they must. Gmail and Apple Mail also get a one-click unsubscribe header.
const OPT = "CREATE TABLE IF NOT EXISTS mail_optout (email TEXT PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP)";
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
async function optedOut(email: string) {
  try { return (await d1All("SELECT 1 FROM mail_optout WHERE email = ?", [email.trim().toLowerCase()])).length > 0; }
  catch { return false; } // no table yet: nobody has unsubscribed
}

export async function sendEmail(to: string, e: Email) {
  if (!mailOn()) throw new Error("Email isn't set up.");
  if (e.kind === "update" && (await optedOut(to))) return; // they asked not to get these
  const u = await unsubLinks(to);
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name: SITE.name || "Rewind", email: process.env.MAIL_FROM }, replyTo: { email: SITE.support, name: SITE.name || "Rewind" },
      to: [{ email: to }], subject: e.subject, htmlContent: renderEmail(e, SITE.url, u.page), textContent: renderText(e, u.page),
      headers: { "List-Unsubscribe": `<${u.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) { console.error("brevo", r.status, (await r.text()).slice(0, 200)); throw new Error("We couldn't send the email. Please try again in a minute."); }
}

/** An email to a student by account id. Never throws: an email that can't go out must not break what triggered it. */
export async function mailUser(uid: string | null | undefined, make: (name: string | null) => Email) {
  if (!uid || !mailOn()) return;
  try {
    const { findById } = await import("@/lib/auth");
    const u = await findById(uid); if (!u?.email) return;
    await sendEmail(u.email, make(u.full_name));
  } catch (e) { console.error("mail", (e as Error).message); }
}

/** A 6-digit code for signing up, signing in or resetting a password (lib/auth emailCode). */
export async function sendCode(to: string, kind: "signup" | "magic" | "recovery", code: string, lang = "en") {
  if (!mailOn()) throw new Error("Email sign-in isn't available right now — please continue with Google.");
  await sendEmail(to, codeEmail({ kind, code, hi: lang === "hi" }));
}
