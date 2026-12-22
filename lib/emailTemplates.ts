// Rewind's emails, in the site's own look: a light page, one white card, the yellow mark, Inter, ink text, one ink
// button, the facts as plain hairline rows, and a quiet footer with unsubscribe. Minimal on purpose: say what happened,
// show what matters, one thing to do. Tables and inline styles, so Gmail, Outlook and phone apps all show it the same.
// No server-only import, so it can be previewed and tested on its own.
import { SITE } from "./site";
import { weeklyLine, type Poster } from "./voice";

const C = { page: "#F7F6F2", card: "#FFFFFF", line: "#E5E2DA", ink: "#16181D", ink2: "#4A4D56", ink3: "#6D7079", sun: "#FFD43B", tint: "#FFF5D1", sunInk: "#3A3115" };
const SANS = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// a small yellow circle with an ink tick (a plain character, so every inbox shows it)
const tick = `<span style="display:inline-block;width:18px;height:18px;border-radius:50%;background:${C.sun};color:${C.ink};font:700 11px/18px ${SANS};text-align:center">&#10003;</span>`;
export type Row = [label: string, value: string];
export type Kind = "essential" | "update"; // updates stop when someone unsubscribes; receipts and sign-in never do
export type Email = {
  kind: Kind;
  subject: string;
  preheader: string; // the grey line inboxes show after the subject
  status: string; // what happened, a small pill above the headline: "Payment received · ₹29" (not shown on code emails)
  done?: boolean; // a tick in the pill
  title: [plain: string, quiet?: string]; // the second part is set in grey, like the site's headings
  lines: string[];
  code?: { value: string; label: string; expires: string }; // a one-time code, big and alone, like Google's own
  hero?: { big: string; caption: string }; // one number, set huge, above the headline
  // The weekly email speaks instead of reporting: bubbles, like a message from Rewind, the last one yellow and
  // carrying the link. A chat email drops the card, the pill and the headline — it is a different shape, not a variant.
  chat?: { bubbles: string[]; last: string; cta: { label: string; url: string }; tail?: string };
  poster?: Poster; // the weekly email: a picture edge to edge, one line, one button (cta)
  perks?: { title: string; items: Row[] }; // what you get (welcome, Plus)
  rowsHead?: Row; // a heading for the facts: ["Receipt", date]
  rows?: Row[]; // the facts
  cta?: { label: string; url: string };
  note?: string;
  sign?: string; // a sign-off, for the personal ones
  why: string;
};

/** The whole email as HTML. `base` serves the logo; `unsub` is this reader's own unsubscribe link. */
/** The chat-shaped email: no card, no headline, just Rewind talking. */
function renderChat(e: Email, base: string, unsub: string): string {
  const c = e.chat!;
  const bub = (t: string, first: boolean, yellow = false) =>
    `<tr><td style="padding:0 0 9px"><table role="presentation" cellpadding="0" cellspacing="0" style="max-width:420px"><tr><td style="background:${yellow ? C.sun : "#F1F1EE"};border-radius:${first ? "20px 20px 20px 5px" : yellow ? "5px 20px 20px 20px" : "5px 20px 20px 5px"};padding:14px 18px;font:16px/1.55 ${SANS};color:${C.ink}">${t}</td></tr></table></td></tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(e.subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
<style>@media (max-width:480px){.px{padding:24px 18px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.card}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(e.preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.card}"><tr><td class="px" align="center" style="padding:30px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
<tr><td style="padding:0 0 22px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
  <td width="40"><a href="${SITE.url}"><img src="${base}/icons/icon-192.png" width="36" height="36" alt="" style="display:block;border-radius:11px;border:0"></a></td>
  <td style="padding-left:11px"><div style="font:600 15px ${SANS};color:${C.ink}">${esc(SITE.name || "Rewind")}</div><div style="font:13px ${SANS};color:#9AA2B1">now</div></td>
</tr></table></td></tr>
${c.bubbles.map((b, i) => bub(esc(b), i === 0)).join("\n")}
${bub(`${esc(c.last)} <a href="${esc(c.cta.url)}" style="color:${C.ink};font-weight:700;text-decoration:underline">${esc(c.cta.label)}</a>`, false, true)}
<tr><td style="padding:16px 4px 0;border-top:1px solid #F1F1EE;font:13px/1.7 ${SANS};color:#9AA2B1">
${c.tail ? `${esc(c.tail)}<br>` : ""}${esc(e.why)}<br>
<a href="${SITE.url}/contact" style="color:#9AA2B1">Help</a> &nbsp;·&nbsp; <a href="${esc(unsub)}" style="color:#9AA2B1">Unsubscribe</a>
</td></tr></table>
</td></tr></table></body></html>`;
}

/** The poster email: the picture is the message, on its own colour from edge to edge. */
function renderPoster(e: Email, base: string, unsub: string): string {
  const p = e.poster!, to = esc(e.cta!.url), a = `style="color:${p.ink}"`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(e.subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:${p.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(e.preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${p.bg}" style="background:${p.bg}"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td><a href="${to}" style="text-decoration:none"><img src="${base}/email/w/${p.id}.jpg" width="600" alt="${esc(p.alt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;font:700 24px/1.4 ${SANS};color:${p.ink}"></a></td></tr>
<tr><td align="center" style="padding:26px 28px 0;font:600 20px/1.45 ${SANS};color:${p.ink}">${e.lines.map(esc).join("<br>")}</td></tr>
<tr><td align="center" style="padding:22px 28px 38px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${p.btn}" style="background:${p.btn};border-radius:14px"><a href="${to}" style="display:inline-block;padding:17px 34px;font:700 17px ${SANS};color:${p.btnInk};text-decoration:none">${esc(e.cta!.label)}</a></td></tr></table></td></tr>
<tr><td align="center" style="padding:0 28px 30px;font:12.5px/1.8 ${SANS};color:${p.ink}">${esc(e.why)}<br><a href="${SITE.url}" ${a}>${esc(SITE.name || "Rewind")}</a> &nbsp;·&nbsp; <a href="${SITE.url}/contact" ${a}>Help</a> &nbsp;·&nbsp; <a href="${esc(unsub)}" ${a}>Unsubscribe</a></td></tr>
</table></td></tr></table></body></html>`;
}

export function renderEmail(e: Email, base = SITE.url, unsub = `${SITE.url}/account`): string {
  if (e.chat) return renderChat(e, base, unsub);
  if (e.poster) return renderPoster(e, base, unsub);
  const sm = (t: string) => `<p style="margin:0 0 8px;font:600 12px ${SANS};letter-spacing:.6px;text-transform:uppercase;color:${C.ink3}">${t}</p>`;
  const td = (i: number) => `padding:12px 0;${i ? `border-top:1px solid ${C.line};` : ""}font:14px ${SANS}`;
  const rows = e.rows?.length ? `<div style="margin:28px 0 0">${e.rowsHead ? sm(`${esc(e.rowsHead[0])} &middot; ${esc(e.rowsHead[1])}`) : ""}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${C.line};border-bottom:1px solid ${C.line}">
${e.rows.map(([k, v], i) => `<tr><td style="${td(i)};color:${C.ink3}">${esc(k)}</td><td align="right" style="${td(i)};font-weight:600;color:${C.ink}">${esc(v)}</td></tr>`).join("\n")}</table></div>` : "";
  const perks = e.perks ? `<div style="margin:28px 0 0">${sm(esc(e.perks.title))}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${e.perks.items.map(([k, t]) => `<tr><td width="30" valign="top" style="padding:8px 0 0">${tick}</td><td style="padding:6px 0 8px;font:14px/1.5 ${SANS};color:${C.ink2}"><b style="font-weight:600;color:${C.ink}">${esc(k)}.</b> ${esc(t)}</td></tr>`).join("\n")}</table></div>` : "";
  const cta = e.cta ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:30px 0 0"><tr><td style="background:${C.ink};border-radius:99px">
<a href="${esc(e.cta.url)}" style="display:inline-block;padding:14px 26px;font:600 15px ${SANS};color:#FFFFFF;text-decoration:none;border-radius:99px">${esc(e.cta.label)}</a></td></tr></table>` : "";
  // the digits are one plain run of text, so Gmail recognises the code (its "Copy code" card) and phones can copy it
  const code = e.code ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 0;background:${C.tint};border-radius:16px"><tr><td align="center" style="padding:20px 16px">
<p style="margin:0;font:600 12px ${SANS};letter-spacing:.6px;text-transform:uppercase;color:${C.sunInk}">${esc(e.code.label)}</p>
<p style="margin:8px 0 0;font:700 38px/1.15 ${SANS};letter-spacing:2px;color:${C.ink};font-variant-numeric:tabular-nums;white-space:nowrap">${esc(e.code.value)}</p>
<p style="margin:6px 0 0;font:13px ${SANS};color:${C.sunInk}">${esc(e.code.expires)}</p>
</td></tr></table>` : "";
  const note = e.note ? `<p style="margin:24px 0 0;font:13px/1.6 ${SANS};color:${C.ink3}">${esc(e.note)}</p>` : "";
  const sign = e.sign ? `<p style="margin:24px 0 0;font:15px ${SANS};color:${C.ink2}">${esc(e.sign)}</p>` : "";
  const pill = e.code ? "" : `<p style="margin:0 0 16px"><span style="display:inline-block;padding:5px 11px;border-radius:99px;background:${C.tint};font:600 12.5px ${SANS};color:${C.sunInk}">${e.done ? "&#10003;&nbsp; " : ""}${esc(e.status)}</span></p>`;
  // one big number, the way a scoreboard says it: the whole email reads from the preview pane
  const hero = e.hero ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;background:${C.tint};border-radius:16px"><tr><td align="center" style="padding:22px 16px 18px">
<p style="margin:0;font:700 56px/1 ${SANS};letter-spacing:-2.5px;color:${C.ink};font-variant-numeric:tabular-nums">${esc(e.hero.big)}</p>
<p style="margin:8px 0 0;font:600 12.5px ${SANS};letter-spacing:.6px;text-transform:uppercase;color:${C.sunInk}">${esc(e.hero.caption)}</p>
</td></tr></table>` : "";
  const [t1, t2] = e.title;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(e.subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
<style>@media (max-width:480px){.px{padding:28px 22px!important}.h1{font-size:24px!important}.pg{padding:12px 8px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(e.preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td class="pg" align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 16px"><a href="${SITE.url}" style="text-decoration:none"><img src="${base}/icons/icon-192.png" width="28" height="28" alt="" style="vertical-align:middle;border-radius:8px;border:0"> <span style="vertical-align:middle;font:700 17px ${SANS};color:${C.ink};letter-spacing:-.4px">rewind<span style="color:#F2685B">.</span></span></a></td></tr>
<tr><td class="px" style="padding:36px 36px;background:${C.card};border:1px solid ${C.line};border-radius:20px;text-align:left">
${pill}${hero}<h1 class="h1" style="margin:0;font:600 27px/1.2 ${SANS};color:${C.ink};letter-spacing:-.7px">${esc(t1)}${t2 ? ` <span style="color:${C.ink3}">${esc(t2)}</span>` : ""}</h1>
${e.lines.map((l) => `<p style="margin:14px 0 0;font:15.5px/1.6 ${SANS};color:${C.ink2}">${esc(l)}</p>`).join("\n")}
${code}${rows}${perks}${cta}${note}${sign}
</td></tr>
<tr><td style="padding:22px 4px 0;font:12.5px/1.8 ${SANS};color:${C.ink3}">
${esc(e.why)}<br>
<a href="${SITE.url}/contact" style="color:${C.ink3}">Help</a> &nbsp;·&nbsp; <a href="${SITE.url}/privacy" style="color:${C.ink3}">Privacy</a> &nbsp;·&nbsp; <a href="${esc(unsub)}" style="color:${C.ink3}">Unsubscribe</a><br>
${esc(SITE.name)} · Every previous year paper, in one place.${e.kind === "essential" ? `<br><span style="font-size:11.5px">Receipts and sign-in emails still arrive after you unsubscribe.</span>` : ""}
</td></tr></table>
</td></tr></table></body></html>`;
}

/** The same email as plain text (some inboxes and every spam filter like having both). */
export function renderText(e: Email, unsub = `${SITE.url}/account`): string {
  if (e.chat) return [...e.chat.bubbles, e.chat.last, "", `${e.chat.cta.label}: ${e.chat.cta.url}`, ...(e.chat.tail ? ["", e.chat.tail] : []),
    "", "—", `${SITE.name} · ${SITE.url}`, e.why, `Unsubscribe: ${unsub}`].join("\n");
  if (e.poster) return [e.poster.alt, "", ...e.lines, "", `${e.cta!.label}: ${e.cta!.url}`, "", "—", `${SITE.name} · ${SITE.url}`, e.why, `Unsubscribe: ${unsub}`].join("\n");
  return [e.status, "", e.title.filter(Boolean).join(" "), "", ...e.lines, ...(e.code ? ["", `${e.code.label} is ${e.code.value}`, e.code.expires] : []), ...(e.rows || []).map(([k, v]) => `${k}: ${v}`), ...(e.perks ? ["", `${e.perks.title}:`, ...e.perks.items.map(([k, t]) => `• ${k}. ${t}`)] : []),
    ...(e.cta ? ["", `${e.cta.label}: ${e.cta.url}`] : []), ...(e.note ? ["", e.note] : []), ...(e.sign ? ["", e.sign] : []), "", "—", `${SITE.name} · ${SITE.url}`, e.why, `Unsubscribe: ${unsub}`].join("\n");
}

export const day = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const short = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const first = (name?: string | null) => (name || "").trim().split(/\s+/)[0] || "";
// "Ritesh, your pass is active." Only ordinary first words are lower-cased (never Rewind, Revi or a name).
const hey = (name?: string | null, rest = "") => (first(name) ? `${first(name)}, ${/^(Your|Thank|The|We|Every|These|This|Here)\b/.test(rest) ? rest.charAt(0).toLowerCase() + rest.slice(1) : rest}` : rest);
const url = (p: string) => `${SITE.url}${p}`;
const PLUS_PERKS: Row[] = [["No ads", "Not one, anywhere on Rewind."], ["Revi on every paper", "Ask it to explain any question, as often as you like."], ["Unlimited downloads", "Keep every PDF for the night before the exam."]];

// ---- Plus
export const plusOn = (o: { name?: string | null; plan: string; amount: number; until: number; payId: string }): Email => ({
  kind: "essential", 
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
  kind: "update", 
  subject: "3 days of Plus left", preheader: `Your pass ends on ${short(o.until)}. Exams soon? The Exam pass covers 3 months.`,
  status: `Plus ends ${short(o.until)}`, title: ["Three days left.", "Make them count."],
  lines: [hey(o.name, `Your ${o.plan} pass ends on ${day(o.until)}. After that, Revi and downloads go back to the daily limit. Reading stays free, always.`)],
  rows: [["Plan", o.plan], ["Ends on", day(o.until)]],
  cta: { label: "Add 3 months for ₹89", url: url("/plus") },
  note: "Nothing renews automatically. If you do nothing, your pass simply ends.",
  why: "You're getting this because your Rewind Plus is ending soon.",
});
export const plusEnded = (o: { name?: string | null }): Email => ({
  kind: "update", 
  subject: "Your Plus has ended (your papers haven't)", preheader: "Every paper is still free to read.",
  status: "Plus has ended", title: ["Plus took a break.", "Your papers didn't."],
  lines: [hey(o.name, "Your pass has ended. Every paper is still free to read; Revi and downloads are back to the daily limit until you're ready to come back.")],
  cta: { label: "Bring back Plus", url: url("/plus") },
  why: "You're getting this because your Rewind Plus ended.",
});
export const plusRefund = (o: { name?: string | null; plan: string; amount: number; payId: string }): Email => ({
  kind: "essential", 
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
  kind: "update", 
  subject: "Got it. Your paper is in review.", preheader: "We'll email you the moment it's live.",
  status: "Upload received", done: true, title: ["Your paper is", "in good hands."],
  lines: [hey(o.name, "Thank you. We're checking it's filed under the right board, subject and year. That usually takes a day or two, and we'll write the moment it's live.")],
  rows: [["File", o.title], ["Status", "In review"]],
  cta: { label: "Share another paper", url: url("/upload") },
  why: "You're getting this because you uploaded a paper to Rewind.",
});
export const paperLive = (o: { name?: string | null; title: string; detail?: string | null; paperId?: string | null; rank?: number | null }): Email => ({
  kind: "update", 
  subject: `Your ${o.title} paper is live`, preheader: "It's on Rewind now, with your name on it.",
  status: "Paper published", done: true, title: ["Somewhere, a junior just", "found your paper."],
  lines: [hey(o.name, `Your ${o.title} paper is on Rewind now, credited to you. That's one less late-night search for someone.`)],
  rows: [["Paper", o.title], ...(o.detail ? [["From", o.detail] as Row] : []), ["Credited to", first(o.name) || "You"], ...(o.rank ? [["This week", `#${o.rank} on the leaderboard`] as Row] : [])],
  cta: { label: "See your paper live", url: o.paperId ? url(`/paper/${o.paperId}`) : url("/leaderboard") },
  why: "You're getting this because a paper you shared went live on Rewind.",
});
export const uploadDeclined = (o: { name?: string | null; title: string; reason?: string | null }): Email => ({
  kind: "update", 
  subject: "Your upload needs one more try", preheader: "A clearer copy usually does it.",
  status: "Not published yet", title: ["So close.", "One clearer copy and it's in."],
  lines: [o.reason || "We couldn't read this one well enough to publish it.", "A photo of each full page in good light, or the original PDF, usually does it. Thank you for trying."],
  rows: [["File", o.title]],
  cta: { label: "Upload a clearer copy", url: url("/upload") },
  why: "You're getting this because you uploaded a paper to Rewind.",
});
export const requestFound = (o: { name?: string | null; title: string; paperId: string }): Email => ({
  kind: "update", 
  subject: `Found it: ${o.title}`, preheader: "The paper you asked for is on Rewind. Free to read.",
  status: "Request found", done: true, title: ["You asked.", "We found it."],
  lines: [hey(o.name, "The paper you requested is on Rewind now, free to read and download.")],
  rows: [["Paper", o.title]],
  cta: { label: "Open the paper", url: url(`/paper/${o.paperId}`) },
  why: "You're getting this because you asked Rewind for this paper.",
});
export const requestNotFound = (o: { name?: string | null; title: string; reason?: string | null }): Email => ({
  kind: "update", 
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
  kind: "update", 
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
/** The weekly email to every account (lib/digest.ts, Sundays): this week's poster, or its plain message (lib/voice). */
export const weekly = (o: { name?: string | null; at?: Date }): Email => {
  const w = weeklyLine(o.at), n = first(o.name), [a, ...more] = w.lines;
  const lines = [n ? `${n}, ${a}` : a.charAt(0).toUpperCase() + a.slice(1), ...more], cta = { label: w.cta, url: url(w.path) };
  const e = { kind: "update" as const, subject: w.subject, preheader: w.preheader, status: "", title: ["", ""] as [string, string], why: "One email a week, because you have a Rewind account." };
  return w.poster ? { ...e, lines, cta, poster: w.poster } : { ...e, lines: [], chat: { bubbles: lines.slice(0, -1), last: lines[lines.length - 1], cta } };
};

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
    kind: "essential", subject: k.subject(o.code), preheader: `${L.label}: ${o.code}. ${L.expires}`,
    status: k.status, title: k.title as [string, string], lines: [k.line],
    code: { value: o.code, label: L.label, expires: L.expires }, note: L.note, why: k.why,
  };
};
export const supportReply = (): Email => ({
  kind: "essential", 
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
  ...Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`weekly-${i + 1}`, weekly({ name: "Ritesh Kumar", at: new Date(Date.UTC(2026, 11, 27 + i * 7, 12)) })])),
};
