import "server-only";
import { SITE } from "@/lib/site";

// Emails to students (confirm your email, sign-in link, reset password) through Brevo. Needs BREVO_API_KEY and
// MAIL_FROM (an address verified in Brevo) in Vercel's settings; without them email sign-in steps say so plainly.
export const mailOn = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);

const T = {
  signup: { en: ["Confirm your email for Rewind", "Confirm your email", "Tap below to finish creating your Rewind account.", "Confirm email"], hi: ["Rewind के लिए अपना ईमेल कन्फ़र्म करें", "ईमेल कन्फ़र्म करें", "अपना Rewind अकाउंट बनाने के लिए नीचे टैप करें।", "ईमेल कन्फ़र्म करें"] },
  magic: { en: ["Your Rewind sign-in link", "Sign in to Rewind", "Tap below to sign in. The link works once, for an hour.", "Sign in"], hi: ["आपका Rewind साइन-इन लिंक", "Rewind में साइन इन करें", "साइन इन करने के लिए नीचे टैप करें। लिंक एक बार, एक घंटे तक चलेगा।", "साइन इन"] },
  recovery: { en: ["Reset your Rewind password", "Choose a new password", "Tap below to set a new password. If you didn't ask for this, ignore this email.", "Set new password"], hi: ["अपना Rewind पासवर्ड रीसेट करें", "नया पासवर्ड चुनें", "नया पासवर्ड सेट करने के लिए नीचे टैप करें। अगर आपने यह नहीं माँगा, तो इसे अनदेखा करें।", "नया पासवर्ड सेट करें"] },
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function sendLink(to: string, kind: keyof typeof T, url: string, lang = "en") {
  if (!mailOn()) throw new Error("Email sign-in isn't available right now — please continue with Google.");
  const [subject, title, body, cta] = T[kind][lang === "hi" ? "hi" : "en"];
  const html = `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#0e1a3a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:440px;background:#fff;border-radius:16px;padding:32px 28px"><tr><td>
<p style="margin:0 0 20px;font-weight:700;font-size:20px">rewind<span style="color:#e5484d">.</span></p>
<h1 style="margin:0 0 8px;font-size:22px">${esc(title)}</h1><p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#3b4a6b">${esc(body)}</p>
<a href="${esc(url)}" style="display:inline-block;background:#1f6feb;color:#fff;text-decoration:none;font-weight:600;padding:13px 22px;border-radius:999px">${esc(cta)}</a>
<p style="margin:24px 0 0;font-size:12px;color:#7a87a6;word-break:break-all">${esc(url)}</p>
</td></tr></table></td></tr></table></body></html>`;
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name: SITE.name || "Rewind", email: process.env.MAIL_FROM }, replyTo: { email: SITE.email, name: SITE.name || "Rewind" }, to: [{ email: to }], subject, htmlContent: html }),
  });
  if (!r.ok) { console.error("brevo", r.status, (await r.text()).slice(0, 200)); throw new Error("We couldn't send the email. Please try again in a minute."); }
}
