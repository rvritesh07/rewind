// Rewind's emails, as HTML every inbox shows the same (tables and inline styles; Gmail, Outlook and phone apps ignore
// most CSS). Each email is one bold poster: a big header drawn in Illustrator (served from /email/*.png), then a short
// hello, the details that matter in a card, one pill button and a quiet footer. Light theme, one type family.
// No server-only import, so the templates can be previewed and tested on their own.
import { SITE } from "./site";

// Always light, like the app. The email is a white sheet on an off-white page (so the poster and the words sit apart
// from the inbox around them), with soft cards, navy ink, brand blue labels and the sun-yellow button.
type Theme = { page: string; bg: string; card: string; edge: string; ink: string; ink2: string; ink3: string; accent: string; btn: string; btnInk: string };
export const THEMES: Record<"light", Theme> = {
  light: { page: "#ECEFF5", bg: "#FFFFFF", card: "#F6F8FC", edge: "#E3E9F4", ink: "#0E1A3A", ink2: "#4B5877", ink3: "#8A96B3", accent: "#2F6BEA", btn: "#FFD43B", btnInk: "#0E1A3A" },
};
const FONT = "Geist,Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export type Row = [label: string, value: string];
export type Email = {
  theme: keyof typeof THEMES;
  subject: string;
  preheader: string; // the grey line inboxes show after the subject
  hero: string; // file in /public/email (1200 wide)
  heroAlt: string;
  title: string;
  lines: string[]; // short paragraphs (plain text, escaped here)
  perks?: { title: string; perks: { icon: string; title: string; text: string }[] }; // a card of what you get
  rows?: { title: string; rows: Row[]; status?: string }; // a details card (receipt, paper, request)
  cta?: { label: string; url: string };
  note?: string; // small print under the button
  why: string; // why this email arrived (footer)
};

/** The whole email as HTML. `base` is where the pictures are served from (the live site by default). */
export function renderEmail(e: Email, base = SITE.url): string {
  const t = THEMES[e.theme];
  const label = (s: string) => `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:-15px auto 6px"><tr><td style="background:${t.bg};border:1px solid ${t.edge};border-radius:99px;padding:7px 18px;font:800 11.5px ${FONT};letter-spacing:3px;color:${t.accent};text-transform:uppercase">${esc(s)}</td></tr></table>`;
  const card = (inner: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 6px;background:${t.card};border:1px solid ${t.edge};border-radius:20px"><tr><td style="padding:0 22px 18px">${inner}</td></tr></table>`;
  const perks = e.perks ? card(label(e.perks.title) + e.perks.perks.map((p) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px"><tr>
<td width="64" valign="top"><img src="${base}/email/${p.icon}" width="52" height="52" alt="" style="display:block;border:0"></td>
<td valign="middle" style="font:15px/1.45 ${FONT};color:${t.ink2}"><b style="display:block;font:700 17px ${FONT};color:${t.ink};margin-bottom:2px">${esc(p.title)}</b>${esc(p.text)}</td></tr></table>`).join("")) : "";
  const rows = e.rows ? card(label(e.rows.title) + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px">${e.rows.rows.map(([k, v], i) => `<tr>
<td style="padding:11px 0;font:12px ${FONT};letter-spacing:1.2px;text-transform:uppercase;color:${t.ink3};${i ? `border-top:1px solid ${t.edge};` : ""}">${esc(k)}</td>
<td align="right" style="padding:11px 0;font:600 15px ${FONT};color:${t.ink};${i ? `border-top:1px solid ${t.edge};` : ""}">${esc(v)}</td></tr>`).join("")}
${e.rows.status ? `<tr><td style="padding:11px 0;font:12px ${FONT};letter-spacing:1.2px;text-transform:uppercase;color:${t.ink3};border-top:1px solid ${t.edge}">Status</td><td align="right" style="padding:11px 0;font:700 15px ${FONT};color:#5DD08E;border-top:1px solid ${t.edge}">&#9679; ${esc(e.rows.status)}</td></tr>` : ""}</table>`) : "";
  const cta = e.cta ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:30px auto 4px"><tr><td style="border-radius:99px;background:${t.btn}">
<a href="${esc(e.cta.url)}" style="display:inline-block;padding:17px 40px;font:800 15px ${FONT};letter-spacing:1.6px;text-transform:uppercase;color:${t.btnInk};text-decoration:none;border-radius:99px">${esc(e.cta.label)}</a></td></tr></table>` : "";
  const note = e.note ? `<p style="margin:16px 0 0;text-align:center;font:12.5px/1.6 ${FONT};color:${t.ink3}">${esc(e.note)}</p>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(e.subject)}</title></head>
<body style="margin:0;padding:0;background:${t.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(e.preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${t.page}"><tr><td align="center" style="padding:24px 10px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${t.bg};border:1px solid ${t.edge};border-radius:26px;overflow:hidden">
<tr><td><img src="${base}/email/${e.hero}" width="600" alt="${esc(e.heroAlt)}" style="display:block;width:100%;height:auto;border:0;border-bottom:1px solid ${t.edge}"></td></tr>
<tr><td style="padding:34px 28px 40px">
<h1 style="margin:0 0 10px;text-align:center;font:800 26px/1.25 ${FONT};color:${t.ink};letter-spacing:-.4px">${esc(e.title)}</h1>
${e.lines.map((l) => `<p style="margin:0 0 10px;text-align:center;font:16px/1.6 ${FONT};color:${t.ink2}">${esc(l)}</p>`).join("\n")}
${perks}${rows}${cta}${note}
</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td align="center" style="padding:28px 28px 40px;font:12.5px/1.8 ${FONT};color:${t.ink3}">
<div style="font:800 30px ${FONT};letter-spacing:-1px;color:${t.ink}">rewind<span style="color:#E5484D">.</span></div>
<div style="font:800 10.5px ${FONT};letter-spacing:3px;text-transform:uppercase;color:${t.accent};margin:2px 0 14px">Every PYQ, in one place</div>
${esc(e.why)}<br>
<a href="${SITE.url}/contact" style="color:${t.ink3}">Help</a> &nbsp;·&nbsp; <a href="${SITE.url}/refunds" style="color:${t.ink3}">Refunds</a> &nbsp;·&nbsp; <a href="${SITE.url}/privacy" style="color:${t.ink3}">Privacy</a><br>
${esc(`${SITE.name} · ${SITE.address}`)}
</td></tr></table>
</td></tr></table></body></html>`;
}

/** The same email as plain text, for inboxes that don't show HTML (and spam filters, which like both). */
export function renderText(e: Email): string {
  return [e.title, "", ...e.lines, ...(e.perks ? ["", ...e.perks.perks.map((p) => `• ${p.title}: ${p.text}`)] : []), ...(e.rows ? ["", ...e.rows.rows.map(([k, v]) => `${k}: ${v}`)] : []),
    ...(e.cta ? ["", `${e.cta.label}: ${e.cta.url}`] : []), ...(e.note ? ["", e.note] : []), "", "—", `${SITE.name} · ${SITE.url}`, e.why].join("\n");
}

export const day = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const first = (name?: string | null) => (name || "").trim().split(/\s+/)[0] || "";

// ---- the emails
export const plusOn = (o: { name?: string | null; plan: string; amount: number; until: number; payId: string }): Email => ({
  theme: "light",
  subject: "You're on Rewind Plus",
  preheader: `No ads and no daily limits until ${day(o.until)}.`,
  hero: "plus-hero.png", heroAlt: "You're on Rewind Plus",
  title: first(o.name) ? `${first(o.name)}, your pass is live.` : "Your pass is live.",
  lines: ["Thanks for backing Rewind. Every paper is open, with nothing in your way."],
  perks: { title: "Your benefits", perks: [
    { icon: "icon-noads.png", title: "No ads, ever", text: "Read and revise without a single interruption." },
    { icon: "icon-revi.png", title: "Revi on every paper", text: "Ask about any question, on any paper, any day." },
    { icon: "icon-download.png", title: "Unlimited downloads", text: "Every PDF, as many as you need, for offline study." },
  ] },
  rows: { title: "Your receipt", rows: [["Plan", o.plan], ["Paid", `₹${o.amount}`], ["Valid till", day(o.until)], ["Payment ID", o.payId]], status: "Active" },
  cta: { label: "Start studying", url: SITE.url },
  note: "Plus never renews on its own, so you're never charged again without choosing to. Keep this email as your receipt.",
  why: "You're getting this because you bought Rewind Plus.",
});

const url = (p: string) => `${SITE.url}${p}`;
const hi = (name?: string | null) => (first(name) ? `${first(name)}, ` : "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const plusEnding = (o: { name?: string | null; plan: string; until: number }): Email => ({
  theme: "light", subject: "Your Rewind Plus ends in 3 days", preheader: `Plus ends on ${day(o.until)}. Add time in one tap.`,
  hero: "plus-ending.png", heroAlt: "Your Plus ends in 3 days",
  title: cap(`${hi(o.name)}3 days of Plus left.`),
  lines: [`Your ${o.plan} pass ends on ${day(o.until)}. After that, reading stays free, and Revi and downloads go back to the daily limit.`],
  rows: { title: "Your pass", rows: [["Plan", o.plan], ["Ends on", day(o.until)]], status: "Active" },
  cta: { label: "Add more time", url: url("/plus") },
  note: "Nothing renews on its own. Add time only if you want to.",
  why: "You're getting this because your Rewind Plus is ending soon.",
});
export const plusEnded = (o: { name?: string | null }): Email => ({
  theme: "light", subject: "Your Rewind Plus has ended", preheader: "Reading papers stays free. Plus is one tap away if you want it back.",
  hero: "plus-ended.png", heroAlt: "Your Plus has ended",
  title: cap(`${hi(o.name)}thanks for studying with Plus.`),
  lines: ["Your pass has ended. Every paper is still free to read, and Revi and downloads are back to the daily limit.", "Exams coming up? The Exam pass covers 3 months for ₹89."],
  cta: { label: "Get Plus again", url: url("/plus") },
  why: "You're getting this because your Rewind Plus ended.",
});
export const plusRefund = (o: { name?: string | null; plan: string; amount: number; payId: string }): Email => ({
  theme: "light", subject: "Your Rewind refund is on its way", preheader: `₹${o.amount} is on its way back to you.`,
  hero: "plus-refund.png", heroAlt: "Your refund is on its way",
  title: cap(`${hi(o.name)}your refund is done.`),
  lines: ["We've sent the money back. Banks usually show it within 5–7 working days. Plus from this payment has ended."],
  rows: { title: "Your refund", rows: [["Plan", o.plan], ["Refunded", `₹${o.amount}`], ["Payment ID", o.payId], ["Goes back to", "Your card, UPI or bank"]] },
  cta: { label: "Keep studying free", url: SITE.url },
  note: "Not in your account after 7 working days? Reply to this email with the payment ID.",
  why: "You're getting this because a Rewind Plus payment was refunded.",
});

export const uploadReceived = (o: { name?: string | null; title: string }): Email => ({
  theme: "light", subject: "We've got your paper", preheader: "It's in review. We'll tell you when it's live.",
  hero: "upload-received.png", heroAlt: "We've got your paper",
  title: cap(`${hi(o.name)}thanks for sharing!`),
  lines: ["Your paper is with our team for a quick check, so it's filed under the right board, subject and year. Usually within a day or two."],
  rows: { title: "Your upload", rows: [["Paper", o.title]], status: "In review" },
  cta: { label: "Share another paper", url: url("/upload") },
  why: "You're getting this because you uploaded a paper to Rewind.",
});
export const paperLive = (o: { name?: string | null; title: string; detail?: string | null; paperId?: string | null; rank?: number | null }): Email => ({
  theme: "light", subject: "Your paper is live on Rewind", preheader: "Students can read it right now, with your name on it.",
  hero: "paper-live.png", heroAlt: "Your paper is live",
  title: cap(`${hi(o.name)}you just helped your juniors.`),
  lines: ["Your paper is published and credited to you. Every student who opens it has you to thank."],
  rows: { title: "Your paper", rows: [["Paper", o.title], ...(o.detail ? [["Details", o.detail] as Row] : []), ...(o.rank ? [["This week", `#${o.rank} on the leaderboard`] as Row] : [])], status: "Live" },
  cta: { label: "See your paper", url: o.paperId ? url(`/paper/${o.paperId}`) : url("/leaderboard") },
  why: "You're getting this because a paper you shared went live on Rewind.",
});
export const uploadDeclined = (o: { name?: string | null; title: string; reason?: string | null }): Email => ({
  theme: "light", subject: "We couldn't publish your paper", preheader: "A clearer, full-page copy usually fixes it.",
  hero: "upload-declined.png", heroAlt: "We couldn't publish it",
  title: cap(`${hi(o.name)}almost there.`),
  lines: [o.reason || "We couldn't read this one well enough to publish it.", "A clear photo of each full page, or the original PDF, usually does it. Thanks for trying!"],
  rows: { title: "Your upload", rows: [["File", o.title]] },
  cta: { label: "Upload again", url: url("/upload") },
  why: "You're getting this because you uploaded a paper to Rewind.",
});
export const requestFound = (o: { name?: string | null; title: string; paperId: string }): Email => ({
  theme: "light", subject: "The paper you asked for is on Rewind", preheader: "Open it now, free.",
  hero: "request-found.png", heroAlt: "We found your paper",
  title: cap(`${hi(o.name)}we found it.`),
  lines: ["You asked, we looked. The paper is on Rewind now, free to read and download."],
  rows: { title: "Your request", rows: [["Paper", o.title]], status: "Found" },
  cta: { label: "Open the paper", url: url(`/paper/${o.paperId}`) },
  why: "You're getting this because you asked Rewind for this paper.",
});

export const welcome = (o: { name?: string | null }): Email => ({
  theme: "light", subject: "Welcome to Rewind", preheader: "Every previous year paper, in one place. Free.",
  hero: "welcome.png", heroAlt: "Welcome to Rewind",
  title: cap(`${hi(o.name)}welcome aboard.`),
  lines: ["Rewind has previous year papers for school boards, universities, entrance exams and government jobs. Reading is free, always."],
  perks: { title: "Start here", perks: [
    { icon: "icon-search.png", title: "Find your paper", text: "Pick your board or university, then your course and subject." },
    { icon: "icon-revi.png", title: "Ask Revi", text: "Stuck on a question? Revi explains it, step by step." },
    { icon: "icon-save.png", title: "Save for later", text: "Tap the bookmark and your papers wait for you on every device." },
  ] },
  cta: { label: "Find a paper", url: url("/papers") },
  why: "You're getting this because you created a Rewind account.",
});
export const confirmEmail = (o: { link: string }): Email => ({
  theme: "light", subject: "Confirm your email for Rewind", preheader: "One tap and your account is ready.",
  hero: "confirm-email.png", heroAlt: "Confirm your email",
  title: "One tap and you're in.", lines: ["Confirm this is your email to finish creating your Rewind account."],
  cta: { label: "Confirm email", url: o.link }, note: `Button not working? Paste this link in your browser: ${o.link}`,
  why: "You're getting this because someone signed up for Rewind with this email. Not you? Ignore it.",
});
export const signInLink = (o: { link: string }): Email => ({
  theme: "light", subject: "Your Rewind sign-in link", preheader: "It works once, for an hour.",
  hero: "sign-in.png", heroAlt: "Your sign-in link",
  title: "Here's your way in.", lines: ["Tap below to sign in to Rewind. The link works once, for an hour."],
  cta: { label: "Sign in", url: o.link }, note: `Button not working? Paste this link in your browser: ${o.link}`,
  why: "You're getting this because someone asked to sign in to Rewind with this email. Not you? Ignore it.",
});
export const resetPassword = (o: { link: string }): Email => ({
  theme: "light", subject: "Reset your Rewind password", preheader: "Choose a new password in a minute.",
  hero: "reset-password.png", heroAlt: "Reset your password",
  title: "Let's get you back in.", lines: ["Tap below to choose a new password. If you didn't ask for this, you can ignore this email; your password stays the same."],
  cta: { label: "Set new password", url: o.link }, note: `Button not working? Paste this link in your browser: ${o.link}`,
  why: "You're getting this because a password reset was asked for this email.",
});
export const supportReply = (): Email => ({
  theme: "light", subject: "We've got your message", preheader: "We reply within 2 working days.",
  hero: "support.png", heroAlt: "We've got your message",
  title: "Thanks for writing to Rewind.", lines: ["A real person on our team will read it and reply within 2 working days.", "Meanwhile, these might help:"],
  perks: { title: "Quick help", perks: [
    { icon: "icon-flag.png", title: "A paper is wrong or won't open", text: "Use \"Something wrong with this paper?\" on that paper's page." },
    { icon: "icon-receipt.png", title: "Plus and refunds", text: "See rewindpyq.com/refunds for how refunds work." },
    { icon: "icon-user.png", title: "Your account", text: "Change your name or delete your account at rewindpyq.com/account." },
  ] },
  why: "This is an automatic reply to your email to Rewind support.",
});

/** Every email with sample details, for previews and tests. */
export const SAMPLES: Record<string, Email> = {
  "plus-on": plusOn({ name: "Ritesh Kumar", plan: "Monthly", amount: 29, until: Date.parse("2026-12-31T18:00:00Z"), payId: "pay_Rk29XyQ81mNp" }),
  "plus-ending": plusEnding({ name: "Ritesh Kumar", plan: "Monthly", until: Date.parse("2026-12-31T18:00:00Z") }),
  "plus-ended": plusEnded({ name: "Ritesh Kumar" }),
  "plus-refund": plusRefund({ name: "Ritesh Kumar", plan: "Monthly", amount: 29, payId: "pay_Rk29XyQ81mNp" }),
  "upload-received": uploadReceived({ name: "Ritesh Kumar", title: "BCA Sem 4 Software Engineering 2025.pdf" }),
  "paper-live": paperLive({ name: "Ritesh Kumar", title: "Software Engineering", detail: "BCA · SKMU · 2025", paperId: "x", rank: 3 }),
  "upload-declined": uploadDeclined({ name: "Ritesh Kumar", title: "IMG_2041.jpg", reason: "Part of the page was cut off in the photo." }),
  "request-found": requestFound({ name: "Ritesh Kumar", title: "SKMU BCA Computer Graphics 2025", paperId: "x" }),
  welcome: welcome({ name: "Ritesh Kumar" }),
  "confirm-email": confirmEmail({ link: "https://rewindpyq.com/verify?t=sample" }),
  "sign-in": signInLink({ link: "https://rewindpyq.com/verify?t=sample" }),
  "reset-password": resetPassword({ link: "https://rewindpyq.com/verify?t=sample" }),
  support: supportReply(),
};
