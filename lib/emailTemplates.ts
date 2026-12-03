// Rewind's emails. Editorial and calm: a warm cream sheet, one studio render that says what happened, a serif
// headline with one turn of phrase in italics, a short note in Geist, the facts that matter in a white card, one
// specific button, and a quiet footer with unsubscribe. Two fonts only (Instrument Serif + Geist, with safe
// fallbacks). A status pill says what happened before the headline does its job. Tables and inline styles, so Gmail,
// Outlook and phone apps all show it the same. No server-only import, so it can be previewed and tested on its own.
import { SITE } from "./site";

const C = { page: "#EDE6D8", sheet: "#F6F0E4", card: "#FFFFFF", line: "#E6DDCB", ink: "#16181F", ink2: "#5B5649", ink3: "#958C7A", sun: "#FFD43B", btn: "#16181F", btnInk: "#F6F0E4" };
const SANS = "Geist,Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF = "'Instrument Serif',Georgia,'Times New Roman',serif";
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// a small ink circle with a white tick (a plain character, so every inbox shows it)
const tick = (n: number) => `<span style="display:inline-block;width:${n}px;height:${n}px;border-radius:50%;background:${C.ink};color:#fff;font:700 ${Math.round(n * .6)}px/${n}px ${SANS};text-align:center;vertical-align:middle">&#10003;</span>`;
export type Row = [label: string, value: string];
export type Kind = "essential" | "update"; // updates stop when someone unsubscribes; receipts and sign-in never do
export type Email = {
  kind: Kind;
  subject: string;
  preheader: string; // the grey line inboxes show after the subject
  hero?: string; // a small square render in /public/email/i (240 px PNG on the sheet colour, ~7 KB) above the headline
  heroAlt?: string;
  status: string; // what happened, a quiet line above the headline: "Payment received · ₹29" (not shown on code emails)
  done?: boolean; // a tick in the pill
  title: [plain: string, italic?: string]; // the second part is set in italics
  lines: string[];
  code?: { value: string; label: string; expires: string }; // a one-time code, big and alone, like Google's own
  perks?: { title: string; items: Row[] }; // what you get (welcome, Plus)
  rowsHead?: Row; // a heading for the facts card: ["Receipt", date]
  rows?: Row[]; // the facts card
  cta?: { label: string; url: string };
  note?: string;
  sign?: string; // a sign-off, for the personal ones
  why: string;
};

/** The whole email as HTML. `base` serves the pictures; `unsub` is this reader's own unsubscribe link. */
export function renderEmail(e: Email, base = SITE.url, unsub = `${SITE.url}/account`): string {
  const head = e.rowsHead ? `<tr><td style="padding:18px 22px 4px;font:italic 22px ${SERIF};color:${C.ink}">${esc(e.rowsHead[0])}</td><td align="right" style="padding:18px 22px 4px;font:13px ${SANS};color:${C.ink3}">${esc(e.rowsHead[1])}</td></tr>\n` : "";
  const rows = e.rows?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:30px 0 0;background:${C.card};border:1px solid ${C.line};border-radius:16px;border-collapse:separate">
${head}${e.rows.map(([k, v], i) => `<tr><td style="padding:${i ? 13 : 17}px 22px ${i === e.rows!.length - 1 ? 17 : 13}px;${i ? `border-top:1px solid ${C.line};` : ""}font:14px ${SANS};color:${C.ink3}">${esc(k)}</td><td align="right" style="padding:${i ? 13 : 17}px 22px ${i === e.rows!.length - 1 ? 17 : 13}px;${i ? `border-top:1px solid ${C.line};` : ""}font:600 14.5px ${SANS};color:${C.ink}">${esc(v)}</td></tr>`).join("\n")}</table>` : "";
  const perks = e.perks ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:30px 0 0;background:${C.card};border:1px solid ${C.line};border-radius:16px;border-collapse:separate">
<tr><td colspan="2" style="padding:20px 22px 6px;text-align:left;font:italic 22px ${SERIF};color:${C.ink}">${esc(e.perks.title)}</td></tr>
${e.perks.items.map(([k, t], i) => `<tr><td width="34" valign="top" style="padding:${i ? 14 : 12}px 0 ${i === e.perks!.items.length - 1 ? 20 : 0}px 22px">${tick(20)}</td><td style="padding:${i ? 14 : 12}px 22px ${i === e.perks!.items.length - 1 ? 20 : 0}px 10px;text-align:left;font:14px/1.5 ${SANS};color:${C.ink2}"><b style="display:block;font:600 15px/1.4 ${SANS};color:${C.ink}">${esc(k)}</b>${esc(t)}</td></tr>`).join("\n")}</table>` : "";
  const cta = e.cta ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:34px auto 0"><tr><td style="background:${C.btn};border-radius:99px">
<a href="${esc(e.cta.url)}" style="display:inline-block;padding:16px 30px;font:600 15px ${SANS};color:${C.btnInk};text-decoration:none;border-radius:99px">${esc(e.cta.label)}</a></td></tr></table>` : "";
  // the digits are one plain run of text, so Gmail recognises the code (its "Copy code" card) and phones can copy it
  const code = e.code ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:18px auto 0;background:${C.card};border:1px solid ${C.line};border-radius:18px;border-collapse:separate"><tr><td align="center" style="padding:16px 22px 18px">
<p style="margin:0;font:600 12px ${SANS};letter-spacing:1.2px;text-transform:uppercase;color:${C.ink3}">${esc(e.code.label)}</p>
<p style="margin:8px 0 0;padding-left:6px;font:700 34px/1.15 ${SANS};letter-spacing:6px;color:${C.ink};font-variant-numeric:tabular-nums;white-space:nowrap">${[...e.code.value].map((d, i) => `<span class="d d${i}">${esc(d)}</span>`).join("")}</p>
</td></tr></table>` : "";
  const expires = e.code ? `<p style="margin:8px 0 0;font:13.5px ${SANS};color:${C.ink3}">${esc(e.code.expires)}</p>` : "";
  const note = e.note ? `<p style="margin:22px auto 0;max-width:420px;text-align:center;font:13px/1.65 ${SANS};color:${C.ink3}">${esc(e.note)}</p>` : "";
  const sign = e.sign ? `<p style="margin:30px 0 0;text-align:center;font:italic 19px ${SERIF};color:${C.ink2}">${esc(e.sign)}</p>` : "";
  const [t1, t2] = e.title;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(e.subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;600;700&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet">
<style>.d{display:inline-block;animation:rw-rise .55s cubic-bezier(.2,.9,.3,1.25) both}.d1{animation-delay:.08s}.d2{animation-delay:.16s}.d3{animation-delay:.24s}.d4{animation-delay:.32s}.d5{animation-delay:.4s}@keyframes rw-rise{from{opacity:0;transform:translateY(14px)}}@media (prefers-reduced-motion:reduce){.d{animation:none}}@media (max-width:480px){.px{padding-left:22px!important;padding-right:22px!important}.h1{font-size:36px!important}.h1c{font-size:30px!important}.pg{padding:8px 6px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(e.preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td class="pg" align="center" style="padding:24px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:${C.sheet};border-radius:24px;overflow:hidden">
<tr><td align="center" style="padding:${e.code ? 18 : 24}px 24px 0"><img src="${base}/icons/icon-192.png" width="24" height="24" alt="" style="vertical-align:middle;border-radius:6px"> <span style="vertical-align:middle;font:700 16px ${SANS};color:${C.ink};letter-spacing:-.3px">rewind<span style="color:#E5484D">.</span></span></td></tr>
<tr><td class="px" align="center" style="padding:${e.code ? 14 : 22}px 44px 44px">
${e.hero ? `<img src="${base}/email/${e.hero}" width="${e.code ? 72 : 112}" height="${e.code ? 72 : 112}" alt="${esc(e.heroAlt || "")}" style="display:block;margin:0 auto ${e.code ? 8 : 14}px;border:0">` : ""}
${e.code ? "" : `<p style="margin:0 0 12px;font:600 12.5px ${SANS};letter-spacing:1.1px;text-transform:uppercase;color:${C.ink3}">${e.done ? `<span style="color:#2F9E5B">&#10003;</span>&nbsp; ` : ""}${esc(e.status)}</p>`}
<h1 class="${e.code ? "h1c" : "h1"}" style="margin:0 0 ${e.code ? 0 : 18}px;font:400 ${e.code ? 34 : 42}px/1.08 ${SERIF};color:${C.ink};letter-spacing:-.6px">${esc(t1)}${t2 ? ` <i>${esc(t2)}</i>` : ""}</h1>
${e.code ? "" : e.lines.map((l) => `<p style="margin:0 auto 12px;max-width:440px;font:16px/1.65 ${SANS};color:${C.ink2}">${esc(l)}</p>`).join("\n")}
${code}${e.code ? e.lines.map((l) => `<p style="margin:16px auto 0;max-width:420px;font:15px/1.6 ${SANS};color:${C.ink2}">${esc(l)}</p>`).join("\n") : ""}${expires}${rows}${perks}${cta}${note}${sign}
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px"><tr><td align="center" style="padding:30px 30px 10px;font:12.5px/1.8 ${SANS};color:${C.ink3}">
<span style="font:italic 18px ${SERIF};color:${C.ink2}">Every previous year paper, in one place.</span><br>
${esc(e.why)}<br>
<a href="${SITE.url}/contact" style="color:${C.ink3}">Help</a> &nbsp;·&nbsp; <a href="${SITE.url}/privacy" style="color:${C.ink3}">Privacy</a> &nbsp;·&nbsp; <a href="${esc(unsub)}" style="color:${C.ink3}">Unsubscribe</a><br>
${esc(`${SITE.name} · ${SITE.address}`)}${e.kind === "essential" ? `<br><span style="font-size:11.5px">Receipts and sign-in emails still arrive after you unsubscribe.</span>` : ""}
</td></tr></table>
</td></tr></table></body></html>`;
}

/** The same email as plain text (some inboxes and every spam filter like having both). */
export function renderText(e: Email, unsub = `${SITE.url}/account`): string {
  return [e.status, "", e.title.filter(Boolean).join(" "), "", ...e.lines, ...(e.code ? ["", `${e.code.label}: ${e.code.value}`, e.code.expires] : []), ...(e.rows || []).map(([k, v]) => `${k}: ${v}`), ...(e.perks ? ["", `${e.perks.title}:`, ...e.perks.items.map(([k, t]) => `• ${k}. ${t}`)] : []),
    ...(e.cta ? ["", `${e.cta.label}: ${e.cta.url}`] : []), ...(e.note ? ["", e.note] : []), ...(e.sign ? ["", e.sign] : []), "", "—", `${SITE.name} · ${SITE.url}`, e.why, `Unsubscribe: ${unsub}`].join("\n");
}

export const day = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const short = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const first = (name?: string | null) => (name || "").trim().split(/\s+/)[0] || "";
// "Ritesh, your pass is active." Only ordinary first words are lower-cased (never Rewind, Revi or a name).
const hey = (name?: string | null, rest = "") => (first(name) ? `${first(name)}, ${/^(Your|Thank|The|We|Every)\b/.test(rest) ? rest.charAt(0).toLowerCase() + rest.slice(1) : rest}` : rest);
const url = (p: string) => `${SITE.url}${p}`;
const hero = (k: string, alt: string) => ({ hero: `i/${k}.png`, heroAlt: alt }); // a 240 px square render (~7 KB), shown at 112 px
const PLUS_PERKS: Row[] = [["No ads", "Not one, anywhere on Rewind."], ["Revi on every paper", "Ask it to explain any question, as often as you like."], ["Unlimited downloads", "Keep every PDF for the night before the exam."]];

// ---- Plus
export const plusOn = (o: { name?: string | null; plan: string; amount: number; until: number; payId: string }): Email => ({
  kind: "essential", ...hero("plus-on", "Your Rewind Plus pass"),
  subject: `You're on Plus. No limits till ${short(o.until)}.`, preheader: `Receipt inside: ₹${o.amount}, ${o.plan}.`,
  status: `Payment received · ₹${o.amount}`, done: true, title: ["Study like the limit was", "never there."],
  lines: [hey(o.name, `Your ${o.plan} pass is active. Every paper on Revi, every download, and not a single ad, until ${day(o.until)}.`)],
  rowsHead: ["Receipt", day(Date.now())], rows: [["Plan", o.plan], ["Paid", `₹${o.amount}`], ["Valid till", day(o.until)], ["Payment ID", o.payId]],
  perks: { title: "Unlocked with Plus", items: PLUS_PERKS },
  cta: { label: "Open your next paper", url: SITE.url },
  note: "Plus never renews on its own. You're only charged when you choose to.",
  why: "You're getting this because you bought Rewind Plus. Keep it as your receipt.",
});
export const plusEnding = (o: { name?: string | null; plan: string; until: number }): Email => ({
  kind: "update", ...hero("plus-ending", "Your Plus pass with an hourglass"),
  subject: "3 days of Plus left", preheader: `Your pass ends on ${short(o.until)}. Exams soon? The Exam pass covers 3 months.`,
  status: `Plus ends ${short(o.until)}`, title: ["Three days left.", "Make them count."],
  lines: [hey(o.name, `Your ${o.plan} pass ends on ${day(o.until)}. After that, Revi and downloads go back to the daily limit. Reading stays free, always.`)],
  rows: [["Plan", o.plan], ["Ends on", day(o.until)]],
  cta: { label: "Add 3 months for ₹89", url: url("/plus") },
  note: "Nothing renews automatically. If you do nothing, your pass simply ends.",
  why: "You're getting this because your Rewind Plus is ending soon.",
});
export const plusEnded = (o: { name?: string | null }): Email => ({
  kind: "update", ...hero("plus-ended", "Your Plus pass resting on your papers"),
  subject: "Your Plus has ended (your papers haven't)", preheader: "Every paper is still free to read.",
  status: "Plus has ended", title: ["Plus took a break.", "Your papers didn't."],
  lines: [hey(o.name, "Your pass has ended. Every paper is still free to read; Revi and downloads are back to the daily limit until you're ready to come back.")],
  cta: { label: "Bring back Plus", url: url("/plus") },
  why: "You're getting this because your Rewind Plus ended.",
});
export const plusRefund = (o: { name?: string | null; plan: string; amount: number; payId: string }): Email => ({
  kind: "essential", ...hero("plus-refund", "Coins with an arrow going back"),
  subject: `Your ₹${o.amount} is on its way back`, preheader: "Refunds usually reach you in 5–7 working days.",
  status: `Refund issued · ₹${o.amount}`, done: true, title: ["Your money is", "on its way back."],
  lines: [hey(o.name, `We've refunded your ${o.plan} pass. Banks usually show it in 5–7 working days. Plus from this payment has ended.`)],
  rowsHead: ["Refund", day(Date.now())], rows: [["Refunded", `₹${o.amount}`], ["To", "Your original card, UPI or bank"], ["Payment ID", o.payId]],
  cta: { label: "Keep studying, free", url: SITE.url },
  note: "Not there after 7 working days? Reply to this email with the payment ID and we'll chase it.",
  why: "You're getting this because a Rewind Plus payment was refunded.",
});

// ---- Papers
export const uploadReceived = (o: { name?: string | null; title: string }): Email => ({
  kind: "update", ...hero("upload-received", "A paper in a tray"),
  subject: "Got it. Your paper is in review.", preheader: "We'll email you the moment it's live.",
  status: "Upload received", done: true, title: ["Your paper is", "in good hands."],
  lines: [hey(o.name, "Thank you. We're checking it's filed under the right board, subject and year. That usually takes a day or two, and we'll write the moment it's live.")],
  rows: [["File", o.title], ["Status", "In review"]],
  cta: { label: "Share another paper", url: url("/upload") },
  why: "You're getting this because you uploaded a paper to Rewind.",
});
export const paperLive = (o: { name?: string | null; title: string; detail?: string | null; paperId?: string | null; rank?: number | null }): Email => ({
  kind: "update", ...hero("paper-live", "A paper with an award ribbon"),
  subject: `Your ${o.title} paper is live`, preheader: "It's on Rewind now, with your name on it.",
  status: "Paper published", done: true, title: ["Somewhere, a junior just", "found your paper."],
  lines: [hey(o.name, `Your ${o.title} paper is on Rewind now, credited to you. That's one less late-night search for someone.`)],
  rows: [["Paper", o.title], ...(o.detail ? [["From", o.detail] as Row] : []), ["Credited to", first(o.name) || "You"], ...(o.rank ? [["This week", `#${o.rank} on the leaderboard`] as Row] : [])],
  cta: { label: "See your paper live", url: o.paperId ? url(`/paper/${o.paperId}`) : url("/leaderboard") },
  why: "You're getting this because a paper you shared went live on Rewind.",
});
export const uploadDeclined = (o: { name?: string | null; title: string; reason?: string | null }): Email => ({
  kind: "update", ...hero("upload-declined", "A paper with a pencil and an eraser"),
  subject: "Your upload needs one more try", preheader: "A clearer copy usually does it.",
  status: "Not published yet", title: ["So close.", "One clearer copy and it's in."],
  lines: [o.reason || "We couldn't read this one well enough to publish it.", "A photo of each full page in good light, or the original PDF, usually does it. Thank you for trying."],
  rows: [["File", o.title]],
  cta: { label: "Upload a clearer copy", url: url("/upload") },
  why: "You're getting this because you uploaded a paper to Rewind.",
});
export const requestFound = (o: { name?: string | null; title: string; paperId: string }): Email => ({
  kind: "update", ...hero("request-found", "A magnifying glass on a stack of papers"),
  subject: `Found it: ${o.title}`, preheader: "The paper you asked for is on Rewind. Free to read.",
  status: "Request found", done: true, title: ["You asked.", "We found it."],
  lines: [hey(o.name, "The paper you requested is on Rewind now, free to read and download.")],
  rows: [["Paper", o.title]],
  cta: { label: "Open the paper", url: url(`/paper/${o.paperId}`) },
  why: "You're getting this because you asked Rewind for this paper.",
});
export const requestNotFound = (o: { name?: string | null; title: string; reason?: string | null }): Email => ({
  kind: "update", ...hero("request-found", "A magnifying glass on a stack of papers"),
  subject: `About your request: ${o.title}`, preheader: "We looked, but couldn't find this one.",
  status: "Not found", title: ["We looked everywhere.", "This one couldn't be found. Sorry."],
  lines: [hey(o.name, "We searched for the paper you asked for, but couldn't find a copy to put on Rewind."),
    ...(o.reason ? [`A note from the team: ${o.reason}`] : []),
    "If you or a friend has it, sharing it helps every student after you."],
  rows: [["Paper", o.title]],
  cta: { label: "Share a paper", url: url("/upload") },
  why: "You're getting this because you asked Rewind for this paper.",
});

// ---- Account
export const welcome = (o: { name?: string | null }): Email => ({
  kind: "update", ...hero("welcome", "Papers, a notebook and a highlighter"),
  subject: `Welcome to Rewind${first(o.name) ? `, ${first(o.name)}` : ""}`, preheader: "Every previous year paper, in one place. Free to read, always.",
  status: "Account created", done: true, title: ["Every paper you'll need,", "in one place."],
  lines: [hey(o.name, "Rewind has previous year papers for school boards, universities, entrance exams and government jobs, all in one place.")],
  perks: { title: "Free with your account", items: [["Every paper, free to read", "No paywall, today or later."], ["Revi explains any question", "Step by step, in plain words."],
    ["Download for offline", "PDFs you can open without internet."], ["Ask for a missing paper", "We look for it and email you when it's up."]] },
  cta: { label: "Find your first paper", url: url("/papers") },
  note: "Want no ads at all? Rewind Plus starts at ₹29, and never renews on its own.",
  sign: "— Ritesh, who built Rewind",
  why: "You're getting this because you created a Rewind account.",
});
// ---- one-time codes (sign up, sign in, password reset): the code in the subject too, so a phone's notification shows it
const CODE = {
  en: {
    label: "Your verification code", expires: "Expires in 10 minutes. Works once.", note: "Never share this code. Didn't ask for it? Ignore this email and nothing changes.",
    signup: { subject: (c: string) => `${c} is your Rewind verification code`, status: "Verify your email", title: ["Verify your", "email."], line: "Enter this code on Rewind to verify your email and finish signing up.", why: "You're getting this because this email was used to sign up for Rewind." },
    magic: { subject: (c: string) => `${c} is your Rewind sign-in code`, status: "Sign-in code", title: ["Your sign-in", "code."], line: "Enter this code on Rewind to sign in.", why: "You're getting this because someone asked to sign in to Rewind with this email." },
    admin: { subject: (c: string) => `${c} confirms an admin action on Rewind`, status: "Admin action", title: ["Confirm this", "admin action."], line: "Someone signed in to your admin account asked to delete a student's account. Enter this code only if that was you.", why: "You're getting this because a protected action was started in Rewind's admin." },
    recovery: { subject: (c: string) => `${c} is your Rewind password reset code`, status: "Password reset", title: ["Reset your", "password."], line: "Enter this code on Rewind to choose a new password. Your current one keeps working until you do.", why: "You're getting this because a password reset was asked for on this email." },
  },
  hi: {
    label: "आपका वेरिफ़िकेशन कोड", expires: "10 मिनट तक, सिर्फ़ एक बार चलेगा।", note: "यह कोड किसी से शेयर न करें। अगर आपने नहीं माँगा, तो इस ईमेल को अनदेखा करें।",
    signup: { subject: (c: string) => `${c} आपका Rewind वेरिफ़िकेशन कोड है`, status: "ईमेल वेरिफ़ाई करें", title: ["अपना ईमेल", "वेरिफ़ाई करें।"], line: "ईमेल वेरिफ़ाई करके साइन अप पूरा करने के लिए यह कोड Rewind पर डालें।", why: "यह ईमेल इसलिए आया क्योंकि इस पते से Rewind पर साइन अप किया गया।" },
    magic: { subject: (c: string) => `${c} आपका Rewind साइन-इन कोड है`, status: "साइन-इन कोड", title: ["आपका साइन-इन", "कोड।"], line: "साइन इन करने के लिए यह कोड Rewind पर डालें।", why: "यह ईमेल इसलिए आया क्योंकि इस पते से Rewind में साइन इन माँगा गया।" },
    admin: { subject: (c: string) => `${c} confirms an admin action on Rewind`, status: "Admin action", title: ["Confirm this", "admin action."], line: "Someone signed in to your admin account asked to delete a student's account. Enter this code only if that was you.", why: "You're getting this because a protected action was started in Rewind's admin." },
    recovery: { subject: (c: string) => `${c} आपका Rewind पासवर्ड रीसेट कोड है`, status: "पासवर्ड रीसेट", title: ["अपना पासवर्ड", "रीसेट करें।"], line: "नया पासवर्ड चुनने के लिए यह कोड Rewind पर डालें। तब तक पुराना पासवर्ड चलता रहेगा।", why: "यह ईमेल इसलिए आया क्योंकि इस पते पर पासवर्ड रीसेट माँगा गया।" },
  },
};
export const codeEmail = (o: { kind: "signup" | "magic" | "recovery" | "admin"; code: string; hi?: boolean }): Email => {
  const L = o.hi ? CODE.hi : CODE.en, k = L[o.kind];
  return {
    kind: "essential", ...hero(o.kind === "signup" ? "confirm-email" : o.kind === "magic" || o.kind === "admin" ? "sign-in" : "reset-password", ""), subject: k.subject(o.code), preheader: `${L.label}: ${o.code}. ${L.expires}`,
    status: k.status, title: k.title as [string, string], lines: [k.line],
    code: { value: o.code, label: L.label, expires: L.expires }, note: L.note, why: k.why,
  };
};
export const supportReply = (): Email => ({
  kind: "essential", ...hero("support", "A speech bubble and a paper plane"),
  subject: "We've got your message", preheader: "A real person will reply within 2 working days.",
  status: "Message received", done: true, title: ["Thanks for writing.", "A real person will reply."],
  lines: ["We read every email and reply within 2 working days.", "If it's about a paper, its link helps us move faster. Just reply to this email with it."],
  sign: "— Team Rewind",
  why: "This is an automatic reply to your email to Rewind.",
});

/** Every email with sample details, for previews and tests. */
export const SAMPLES: Record<string, Email> = {
  "plus-on": plusOn({ name: "Ritesh Kumar", plan: "Monthly", amount: 29, until: Date.parse("2026-12-31T18:00:00Z"), payId: "pay_Rk29XyQ81mNp" }),
  "plus-ending": plusEnding({ name: "Ritesh Kumar", plan: "Monthly", until: Date.parse("2026-12-31T18:00:00Z") }),
  "plus-ended": plusEnded({ name: "Ritesh Kumar" }),
  "plus-refund": plusRefund({ name: "Ritesh Kumar", plan: "Monthly", amount: 29, payId: "pay_Rk29XyQ81mNp" }),
  "upload-received": uploadReceived({ name: "Ritesh Kumar", title: "BCA Sem 4 Software Engineering 2025.pdf" }),
  "paper-live": paperLive({ name: "Ritesh Kumar", title: "Software Engineering", detail: "SKMU · BCA · 2025", paperId: "x", rank: 3 }),
  "upload-declined": uploadDeclined({ name: "Ritesh Kumar", title: "IMG_2041.jpg", reason: "Part of the page was cut off in the photo." }),
  "request-found": requestFound({ name: "Ritesh Kumar", title: "SKMU BCA Computer Graphics 2025", paperId: "x" }),
  "request-not-found": requestNotFound({ name: "Ritesh Kumar", title: "Sanskrit Ba 2026 · SKMU · Semester 1", reason: "That couldn't be found :)" }),
  welcome: welcome({ name: "Ritesh Kumar" }),
  "code-signup": codeEmail({ kind: "signup", code: "482913" }),
  "code-sign-in": codeEmail({ kind: "magic", code: "482913" }),
  "code-reset": codeEmail({ kind: "recovery", code: "482913" }),
  "code-reset-hi": codeEmail({ kind: "recovery", code: "482913", hi: true }),
  support: supportReply(),
};
