// Rewind's emails: a hand-drawn doodle that moves (lib/emailArt), a headline with the marker over half of it, one thing to
// do, and the facts as a ticket. Each kind has its own drawing and colour, so a refund never looks like a welcome.
// Tables and inline styles, so Gmail, Outlook and phone apps all show it the same. The words say everything the pictures
// do, for inboxes that hide them. No server-only import, so it can be previewed and tested on its own.
import { ART, type ArtName } from "./emailArt";
import { PLANS, SITE } from "./site";
import { WEEKLY, type Poster, type Weekly } from "./voice";

const C = { page: "#F4F1E8", card: "#FFFFFF", line: "#E5E2DA", ink: "#16181D", ink2: "#3F424B", ink3: "#6D7079", sun: "#FFD43B", tint: "#FFF5D1", sunInk: "#3A3115", mark: "#FFE27A" };
const SANS = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const FONT = `<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">`;
const headTag = (e: Email, css = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(e.subject)}</title>
${FONT}${css ? `\n<style>${css}</style>` : ""}</head>`;
const preview = (e: Email) => `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(e.preheader)}${"&#847;&zwnj;&nbsp;".repeat(30)}</div>`;

// a small yellow circle with an ink tick (a plain character, so every inbox shows it)
const dot = (t: string, on = true, size = 20) => `<span style="display:inline-block;width:${size}px;height:${size}px;border-radius:50%;background:${on ? C.sun : "#ECE9E1"};color:${on ? C.ink : C.ink3};font:700 ${Math.round(size * .58)}px/${size}px ${SANS};text-align:center">${t}</span>`;
export type Row = [label: string, value: string];
export type Kind = "essential" | "update"; // updates stop when someone unsubscribes; receipts and sign-in never do
export type Email = {
  kind: Kind;
  subject: string;
  preheader: string; // the grey line inboxes show after the subject
  status: string; // what happened, a small line above the headline: "Payment received · ₹29"
  done?: boolean; // a tick in front of it
  art?: ArtName; // the drawing on top
  title: [plain: string, marked?: string]; // the second part has the marker over it
  lines: string[];
  quote?: string; // someone's own words
  code?: { value: string; label: string; expires: string }; // a one-time code, big and alone, like Google's own
  steps?: { items: [string, string, string]; at: number }; // where their paper or request is: `at` steps are done
  week?: { until: number; left: number }; // the last seven days of Plus, the ones still left in yellow
  // A plain message instead of a poster: bubbles, the last one yellow and carrying the link
  chat?: { bubbles: string[]; last: string; cta: { label: string; url: string }; tail?: string };
  poster?: Poster; // the marketing email: a picture edge to edge, one line, one button (cta)
  perks?: { title: string; items: Row[] }; // what you get (welcome, Plus)
  rowsHead?: Row; // a heading for the facts: ["Receipt", date]
  rows?: Row[]; // the facts
  cta?: { label: string; url: string };
  note?: string;
  sign?: string; // a sign-off, for the personal ones
  why: string;
};

/** The chat-shaped email: no card, no headline, just Rewind talking. */
function renderChat(e: Email, base: string, unsub: string): string {
  const c = e.chat!;
  const bub = (t: string, first: boolean, yellow = false) =>
    `<tr><td style="padding:0 0 9px"><table role="presentation" cellpadding="0" cellspacing="0" style="max-width:420px"><tr><td style="background:${yellow ? C.sun : "#F1F1EE"};border-radius:${first ? "20px 20px 20px 5px" : yellow ? "5px 20px 20px 20px" : "5px 20px 20px 5px"};padding:14px 18px;font:16px/1.55 ${SANS};color:${C.ink}">${t}</td></tr></table></td></tr>`;
  return `${headTag(e, "@media (max-width:480px){.px{padding:24px 18px!important}}")}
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

/** The marketing email: the picture is the message, on its own colour from edge to edge. A drawn one (p.head) has its joke
 *  as real words under the doodle; the others have it inside the picture. */
function renderPoster(e: Email, base: string, unsub: string): string {
  const p = e.poster!, to = esc(e.cta!.url), a = `style="color:${p.ink}"`;
  const words = p.head ? `<tr><td align="center" class="hd" style="padding:26px 24px 0;font:800 44px/1.06 ${SANS};letter-spacing:-1.8px;color:${p.ink}">${p.head.split("\n").map(esc).join("<br>")}</td></tr>` : "";
  const list = p.list ? `<tr><td align="center" style="padding:24px 24px 0"><table role="presentation" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border:3px solid ${C.ink};border-radius:18px"><tr><td style="padding:18px 24px 20px">
<p style="margin:0 0 6px;font:700 13px ${SANS};color:${C.ink3}">${esc(p.list[0])}</p>${p.list.slice(1).map((l) => `<p style="margin:10px 0 0;font:600 18px/1.35 ${SANS};color:${C.ink}"><span style="display:inline-block;width:18px;height:18px;margin-right:10px;border:2.5px solid ${C.ink};border-radius:5px;vertical-align:-4px;background:${C.sun}"></span>${esc(l)}</p>`).join("")}</td></tr></table></td></tr>` : "";
  return `${headTag(e, "@media (max-width:480px){.hd{font-size:31px!important;letter-spacing:-1.2px!important;padding:24px 14px 0!important}}")}
<body style="margin:0;padding:0;background:${p.bg}">
${preview(e)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${p.bg}" style="background:${p.bg}"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td${p.head ? ` style="padding:18px 0 0"` : ""}><a href="${to}" style="text-decoration:none"><img src="${esc(base + p.src)}" width="600" alt="${esc(p.alt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;font:700 24px/1.4 ${SANS};color:${p.ink}"></a></td></tr>${words}
<tr><td align="center" style="padding:${p.head ? 18 : 26}px 28px 0;font:${p.head ? "500 17.5px/1.55" : "600 20px/1.45"} ${SANS};color:${p.ink}">${e.lines.map(esc).join(p.head ? "<br><br>" : "<br>")}</td></tr>${list}
<tr><td align="center" style="padding:26px 28px 40px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${p.btn}" style="background:${p.btn};border-radius:99px"><a href="${to}" style="display:inline-block;padding:17px 30px;text-align:center;font:700 17px ${SANS};color:${p.btnInk};text-decoration:none">${esc(e.cta!.label)}</a></td></tr></table></td></tr>
<tr><td align="center" style="padding:0 28px 30px;font:12.5px/1.8 ${SANS};color:${p.ink}">${esc(e.why)}<br><a href="${SITE.url}" ${a}>${esc(SITE.name || "Rewind")}</a> &nbsp;·&nbsp; <a href="${SITE.instagram}" ${a}>Instagram</a> &nbsp;·&nbsp; <a href="${SITE.url}/contact" ${a}>Help</a> &nbsp;·&nbsp; <a href="${esc(unsub)}" ${a}>Unsubscribe</a></td></tr>
</table></td></tr></table></body></html>`;
}

const DAY = 86400_000, dateIn = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" }), dayIn = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { weekday: "narrow", timeZone: "Asia/Kolkata" });
/** The whole email as HTML. `base` serves the pictures; `unsub` is this reader's own unsubscribe link. */
export function renderEmail(e: Email, base = SITE.url, unsub = `${SITE.url}/account`): string {
  if (e.chat) return renderChat(e, base, unsub);
  if (e.poster) return renderPoster(e, base, unsub);
  const art = e.art ? `<tr><td style="padding:0;background:${ART[e.art].bg};border-radius:26px 26px 0 0"><img src="${base}/email/d/${e.art}.gif" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:26px 26px 0 0"></td></tr>` : "";
  const cell = (i: number) => `padding:13px 0;${i ? `border-top:1.5px dashed ${C.line};` : ""}font:14.5px/1.4 ${SANS}`;
  // the facts, as a ticket
  const rows = e.rows?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0;background:#FFFDF5;border:2px dashed ${C.ink};border-radius:16px"><tr><td style="padding:${e.rowsHead ? 16 : 6}px 20px 6px">
${e.rowsHead ? `<p style="margin:0 0 4px;font:700 13px ${SANS};color:${C.ink3}">${esc(e.rowsHead[0])}, ${esc(e.rowsHead[1])}</p>` : ""}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${e.rows.map(([k, v], i) => `<tr><td valign="top" style="${cell(i)};color:${C.ink3};padding-right:14px">${esc(k)}</td><td align="right" style="${cell(i)};font-weight:700;color:${C.ink};word-break:break-word">${esc(v)}</td></tr>`).join("\n")}</table></td></tr></table>` : "";
  const perks = e.perks ? `<div style="margin:28px 0 0"><p style="margin:0 0 6px;font:700 15px ${SANS};color:${C.ink}">${esc(e.perks.title)}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${e.perks.items.map(([k, t]) => `<tr><td width="34" valign="top" style="padding:9px 0 0">${dot("&#10003;")}</td><td style="padding:7px 0 9px;font:15px/1.5 ${SANS};color:${C.ink2}"><b style="font-weight:700;color:${C.ink}">${esc(k)}.</b> ${esc(t)}</td></tr>`).join("\n")}</table></div>` : "";
  const steps = e.steps ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0"><tr>
${e.steps.items.map((t, i) => `<td width="33%" align="center" valign="top" style="padding:0 4px">${dot(i < e.steps!.at ? "&#10003;" : String(i + 1), i < e.steps!.at, 34)}<p style="margin:8px 0 0;font:${i <= e.steps!.at ? 700 : 500} 13.5px/1.35 ${SANS};color:${i <= e.steps!.at ? C.ink : C.ink3}">${esc(t)}</p></td>`).join("")}</tr></table>` : "";
  const week = e.week ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="4" style="margin:22px -4px 0"><tr>
${Array.from({ length: 7 }, (_, i) => { const t = e.week!.until - (6 - i) * DAY, on = i >= 7 - e.week!.left; return `<td width="14%" align="center" style="padding:9px 0 10px;border-radius:12px;background:${on ? C.sun : "#F1EEE6"};color:${on ? C.ink : "#9B978C"};font:700 18px/1.1 ${SANS}"><span style="font:600 11px ${SANS}">${dayIn(t)}</span><br>${on ? dateIn(t) : `<s>${dateIn(t)}</s>`}</td>`; }).join("")}</tr></table>` : "";
  const cta = e.cta ? `<table role="presentation" cellpadding="0" cellspacing="0" class="bt" style="margin:30px 0 0"><tr><td align="center" bgcolor="${C.ink}" style="background:${C.ink};border-radius:99px">
<a href="${esc(e.cta.url)}" style="display:block;padding:16px 30px;font:700 16px ${SANS};color:#FFFFFF;text-decoration:none;border-radius:99px">${esc(e.cta.label)}</a></td></tr></table>` : "";
  // the digits are one plain run of text, so Gmail recognises the code (its "Copy code" card) and phones can copy it
  const code = e.code ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 0;background:${C.mark};border-radius:20px"><tr><td align="center" style="padding:22px 12px">
<p style="margin:0;font:600 13.5px ${SANS};color:${C.sunInk}">${esc(e.code.label)}</p>
<p style="margin:8px 0 0;font:800 46px/1.1 ${SANS};letter-spacing:3px;color:${C.ink};font-variant-numeric:tabular-nums;white-space:nowrap">${esc(e.code.value)}</p>
<p style="margin:8px 0 0;font:13.5px ${SANS};color:${C.sunInk}">${esc(e.code.expires)}</p>
</td></tr></table>` : "";
  const quote = e.quote ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 0"><tr><td style="padding:16px 20px;background:${C.tint};border-radius:20px 20px 20px 5px;font:16px/1.55 ${SANS};color:${C.ink}">${esc(e.quote)}</td></tr></table>` : "";
  const note = e.note ? `<p style="margin:24px 0 0;font:13.5px/1.6 ${SANS};color:${C.ink3}">${esc(e.note)}</p>` : "";
  const sign = e.sign ? `<p style="margin:24px 0 0;font:600 15px ${SANS};color:${C.ink}">${esc(e.sign)}</p>` : "";
  const status = e.code ? "" : `<p style="margin:0 0 12px;font:700 14px ${SANS};color:${C.ink3}">${e.done ? `${dot("&#10003;", true, 18)}&nbsp; ` : ""}${esc(e.status)}</p>`;
  const [t1, t2] = e.title, link = `style="color:${C.ink3}"`;
  return `${headTag(e, "@media (max-width:480px){.px{padding:28px 22px 32px!important}.h1{font-size:30px!important;letter-spacing:-1px!important}.pg{padding:14px 8px 24px!important}.bt{width:100%!important}}")}
<body style="margin:0;padding:0;background:${C.page}">
${preview(e)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.page}" style="background:${C.page}"><tr><td class="pg" align="center" style="padding:26px 12px 36px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td align="center" style="padding:0 4px 16px"><a href="${SITE.url}" style="text-decoration:none"><img src="${base}/icons/icon-192.png" width="30" height="30" alt="" style="vertical-align:middle;border-radius:9px;border:0"> <span style="vertical-align:middle;font:800 19px ${SANS};color:${C.ink};letter-spacing:-.6px">rewind<span style="color:#F2685B">.</span></span></a></td></tr>
${art}
<tr><td class="px" style="padding:36px 40px 40px;background:${C.card};border-radius:${art ? "0 0 26px 26px" : "26px"};text-align:left">
${status}<h1 class="h1" style="margin:0;font:800 36px/1.14 ${SANS};color:${C.ink};letter-spacing:-1.4px">${esc(t1)}${t2 ? ` <span style="background:${C.mark};border-radius:7px;padding:0 7px;-webkit-box-decoration-break:clone;box-decoration-break:clone">${esc(t2)}</span>` : ""}</h1>
${e.lines.map((l) => `<p style="margin:16px 0 0;font:16.5px/1.6 ${SANS};color:${C.ink2}">${esc(l)}</p>`).join("\n")}
${quote}${code}${steps}${week}${rows}${perks}${cta}${note}${sign}
</td></tr>
<tr><td align="center" style="padding:24px 16px 0;font:12.5px/1.8 ${SANS};color:${C.ink3}">
<b style="font:700 13.5px ${SANS};color:${C.ink}">Every previous year paper, in one place.</b><br>
${esc(e.why)}${e.kind === "essential" ? " Emails like this still arrive after you unsubscribe." : ""}<br>
<a href="${SITE.instagram}" ${link}>Instagram</a> &nbsp;·&nbsp; <a href="${SITE.url}/contact" ${link}>Help</a> &nbsp;·&nbsp; <a href="${SITE.url}/privacy" ${link}>Privacy</a> &nbsp;·&nbsp; <a href="${esc(unsub)}" ${link}>Unsubscribe</a>
</td></tr></table>
</td></tr></table></body></html>`;
}

/** The same email as plain text (some inboxes and every spam filter like having both). */
export function renderText(e: Email, unsub = `${SITE.url}/account`): string {
  if (e.chat) return [...e.chat.bubbles, e.chat.last, "", `${e.chat.cta.label}: ${e.chat.cta.url}`, ...(e.chat.tail ? ["", e.chat.tail] : []),
    "", "—", `${SITE.name} · ${SITE.url}`, e.why, `Unsubscribe: ${unsub}`].join("\n");
  if (e.poster) return [e.poster.head?.replace(/\n/g, " ") || e.poster.alt, "", ...e.lines, ...(e.poster.list ? ["", e.poster.list[0], ...e.poster.list.slice(1).map((l) => `☐ ${l}`)] : []), "", `${e.cta!.label}: ${e.cta!.url}`, "", "—", `${SITE.name} · ${SITE.url}`, e.why, `Unsubscribe: ${unsub}`].join("\n");
  return [e.status, "", e.title.filter(Boolean).join(" "), "", ...e.lines, ...(e.quote ? ["", `“${e.quote}”`] : []), ...(e.steps ? ["", e.steps.items.map((t, i) => `${i < e.steps!.at ? "✓" : "·"} ${t}`).join("   ")] : []), ...(e.code ? ["", `${e.code.label} is ${e.code.value}`, e.code.expires] : []), ...(e.rows || []).map(([k, v]) => `${k}: ${v}`), ...(e.perks ? ["", `${e.perks.title}:`, ...e.perks.items.map(([k, t]) => `• ${k}. ${t}`)] : []),
    ...(e.cta ? ["", `${e.cta.label}: ${e.cta.url}`] : []), ...(e.note ? ["", e.note] : []), ...(e.sign ? ["", e.sign] : []), "", "—", `${SITE.name} · ${SITE.url}`, e.why, `Unsubscribe: ${unsub}`].join("\n");
}

export const day = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const short = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const first = (name?: string | null) => (name || "").trim().split(/\s+/)[0] || "";
// "Ritesh, your pass is active." Only ordinary first words are lower-cased (never Rewind, Revi or a name).
const hey = (name?: string | null, rest = "") => (first(name) ? `${first(name)}, ${/^(Your|Thank|The|We|Every|These|This|Here)\b/.test(rest) ? rest.charAt(0).toLowerCase() + rest.slice(1) : rest}` : rest);
const url = (p: string) => `${SITE.url}${p}`;
const PLUS_PERKS: Row[] = [["No ads", "Not one, anywhere on Rewind."], ["Revi on every paper", "Ask it to explain any question, as often as you like."], ["Unlimited downloads", "Keep every PDF for the night before the exam."]];
const time = (ms: number) => new Date(ms).toLocaleString("en-IN", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const pass = (plan: string) => (/pass$/i.test(plan) ? plan : `${plan} pass`); // "Exam pass" already says it
const s = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

// ---- Plus
export const plusOn = (o: { name?: string | null; plan: string; amount: number; until: number; payId: string }): Email => ({
  kind: "essential", art: "hug",
  subject: `You're on Plus. No limits till ${short(o.until)}.`, preheader: `Receipt inside: ₹${o.amount}, ${o.plan}. And a thank you.`,
  status: `Payment received, ₹${o.amount}`, done: true, title: ["Limits gone.", "Ads gone too."],
  lines: [hey(o.name, `Thank you, really. I'm Ritesh, who built Rewind, and your ₹${o.amount} helps keep the servers on.`), `Your ${pass(o.plan)} is on until ${day(o.until)}.`],
  rowsHead: ["Receipt", day(Date.now())], rows: [["Plan", o.plan], ["Paid", `₹${o.amount}`], ["Valid till", day(o.until)], ["Payment ID", o.payId]],
  perks: { title: "What just opened up", items: PLUS_PERKS },
  cta: { label: "Open your next paper", url: url("/papers") },
  note: "Plus never renews on its own. You're only charged when you choose to.",
  why: "You're getting this because you bought Rewind Plus. Keep it as your receipt.",
});
/** They had Plus before, or still do: the new days go on top. */
export const plusMore = (o: { name?: string | null; plan: string; amount: number; until: number; payId: string }): Email => ({
  kind: "essential", art: "kettle",
  subject: `More Plus poured. Now till ${short(o.until)}.`, preheader: `Receipt inside: ₹${o.amount}, ${o.plan}.`,
  status: `Payment received, ₹${o.amount}`, done: true, title: ["Welcome back.", "Refill's on."],
  lines: [hey(o.name, `Your ${pass(o.plan)} is added. Any days you had left are still there, and Plus now runs until ${day(o.until)}.`), "Coming back is the best thank you we get."],
  rowsHead: ["Receipt", day(Date.now())], rows: [["Plan", o.plan], ["Paid", `₹${o.amount}`], ["Valid till", day(o.until)], ["Payment ID", o.payId]],
  cta: { label: "Back to the papers", url: url("/papers") },
  note: "Plus never renews on its own. You're only charged when you choose to.",
  why: "You're getting this because you bought Rewind Plus. Keep it as your receipt.",
});
export const plusFailed = (o: { name?: string | null; plan: string; amount: number }): Email => ({
  kind: "update", art: "card",
  subject: `Your ₹${o.amount} payment didn't go through`, preheader: "Plus isn't on yet. If your bank took the money, it comes back by itself.",
  status: "Payment not completed", title: ["The payment tripped.", "It happens."],
  lines: [hey(o.name, `The ₹${o.amount} for your ${pass(o.plan)} didn't reach us, so Plus isn't on yet.`), "If your bank or UPI app shows it as paid, it usually goes back by itself in 5 to 7 working days. If you've already tried again and it worked, ignore this one."],
  cta: { label: "Try again", url: url("/plus") },
  note: "Money gone and not back after 7 working days? Reply to this email and we'll look into it.",
  why: "You're getting this because a Rewind Plus payment was started from your account.",
});
export const plusEnding = (o: { name?: string | null; plan: string; until: number; left?: number }): Email => {
  const n = o.left ?? 3;
  return {
    kind: "update", art: "days", week: { until: o.until, left: n },
    subject: `${s(n, "day")} of Plus left`, preheader: `It ends on ${short(o.until)}. Download what you need before that.`,
    status: `Plus ends ${short(o.until)}`, title: [`${s(n, "day")} left.`, "Download like it's a buffet."],
    lines: [hey(o.name, `Your ${pass(o.plan)} ends on ${day(o.until)}. Every PDF you download before that is yours to keep.`), "After that, Revi and downloads go back to the daily limit. Reading stays free, always."],
    cta: { label: `Add 3 months for ₹${PLANS[1].price}`, url: url("/plus") },
    note: `Just need a month? That's ₹${PLANS[0].price}. Nothing renews by itself: do nothing and your pass simply ends.`,
    why: "You're getting this because your Rewind Plus is ending soon.",
  };
};
export const plusLastDay = (o: { name?: string | null; until: number }): Email => ({
  kind: "update", art: "last",
  subject: "Last day of Plus", preheader: `It ends ${time(o.until)}. One more download for the road?`,
  status: `Ends ${time(o.until)}`, title: ["Last call.", "One more for the road?"],
  lines: [hey(o.name, `Your Plus ends ${time(o.until)}. If there's a paper you've been meaning to download, or a question you've been meaning to ask Revi, now's the time.`)],
  cta: { label: "Keep Plus on", url: url("/plus") },
  note: `₹${PLANS[0].price} for a month, ₹${PLANS[1].price} for three. Nothing renews by itself.`,
  why: "You're getting this because your Rewind Plus ends in a day.",
});
export const plusEnded = (o: { name?: string | null }): Email => ({
  kind: "update", art: "chai",
  subject: "Your Plus has ended (your papers haven't)", preheader: "Every paper is still free to read.",
  status: "Plus has ended", title: ["Plus took a chai break.", "Your papers didn't."],
  lines: [hey(o.name, "Your pass has ended. Thank you for every day of it."), "Every paper is still free to read. Revi and downloads are back to the daily limit until you feel like coming back."],
  cta: { label: "Bring back Plus", url: url("/plus") },
  note: `₹${PLANS[0].price} for a month, ₹${PLANS[1].price} for three.`,
  why: "You're getting this because your Rewind Plus ended.",
});
/** Once, a week after it ended. */
export const plusBack = (o: { name?: string | null }): Email => ({
  kind: "update", art: "boom",
  subject: "It's been a week. The ads say hi.", preheader: `₹${PLANS[0].price} and they go away again.`,
  status: "A week without Plus", title: ["Good things", "come back."],
  lines: [hey(o.name, `Your Plus ended a week ago. If exams are close, ₹${PLANS[1].price} covers the next three months: no ads, every download, Revi on every paper.`), "If they're not, save your money. The papers are free to read anyway."],
  cta: { label: "See Plus", url: url("/plus") },
  note: "We only send this once.",
  why: "You're getting this because you had Rewind Plus.",
});
export const plusRefund = (o: { name?: string | null; plan: string; amount: number; payId: string }): Email => ({
  kind: "essential", art: "coin",
  subject: `Your ₹${o.amount} is on its way back`, preheader: "Refunds usually reach you in 5 to 7 working days.",
  status: `Refund issued, ₹${o.amount}`, done: true, title: [`Your ₹${o.amount} is`, "running home."],
  lines: [hey(o.name, `We've refunded your ${pass(o.plan)}. Banks usually show it in 5 to 7 working days. Plus from this payment has ended.`)],
  rowsHead: ["Refund", day(Date.now())], rows: [["Refunded", `₹${o.amount}`], ["To", "Your original card, UPI or bank"], ["Payment ID", o.payId]],
  cta: { label: "Keep studying, free", url: SITE.url },
  note: "Not there after 7 working days? Reply to this email with the payment ID and we'll chase it.",
  why: "You're getting this because a Rewind Plus payment was refunded.",
});

// ---- Papers
const SENT: [string, string, string] = ["You sent it", "We check it", "It goes live"], ASKED: [string, string, string] = ["You asked", "We look", "You hear back"];
export const uploadReceived = (o: { name?: string | null; title: string }): Email => ({
  kind: "update", art: "filed", steps: { items: SENT, at: 1 },
  subject: "Got it. Your paper is in review.", preheader: "We'll email you the moment it's live.",
  status: "Upload received", done: true, title: ["Your paper is", "in the right drawer."],
  lines: [hey(o.name, "Thank you. We're checking the board, subject and year, which usually takes a day or two. We'll write the moment it's live.")],
  rows: [["File", o.title]],
  cta: { label: "Share another paper", url: url("/upload") },
  why: "You're getting this because you uploaded a paper to Rewind.",
});
export const paperLive = (o: { name?: string | null; title: string; detail?: string | null; paperId?: string | null; rank?: number | null }): Email => ({
  kind: "update", art: "juniors", steps: { items: ["You sent it", "We checked it", "It's live"], at: 3 },
  subject: `Your ${o.title} paper is live`, preheader: "It's on Rewind now, with your name on it.",
  status: "Paper published", done: true, title: ["Somewhere, a junior just", "found your paper."],
  lines: [hey(o.name, `Your ${o.title} paper is on Rewind now, credited to you. That's one less late-night search for someone.`)],
  rows: [["Paper", o.title], ...(o.detail ? [["From", o.detail] as Row] : []), ["Credited to", first(o.name) || "You"], ...(o.rank ? [["This week", `#${o.rank} on the leaderboard`] as Row] : [])],
  cta: { label: "See your paper live", url: o.paperId ? url(`/paper/${o.paperId}`) : url("/leaderboard") },
  why: "You're getting this because a paper you shared went live on Rewind.",
});
export const uploadDeclined = (o: { name?: string | null; title: string; reason?: string | null }): Email => ({
  kind: "update", art: "snap",
  subject: "Your upload needs one more try", preheader: "A clearer copy usually does it.",
  status: "Not published yet", title: ["So close.", "One clearer photo and it's in."],
  lines: [o.reason || "We couldn't read this one well enough to publish it.", "A photo of each full page in good light, or the original PDF, usually does it. Thank you for trying."],
  rows: [["File", o.title]],
  cta: { label: "Upload a clearer copy", url: url("/upload") },
  why: "You're getting this because you uploaded a paper to Rewind.",
});
export const uploadDuplicate = (o: { name?: string | null; title: string; paperId?: string | null }): Email => ({
  kind: "update", art: "twice",
  subject: "Great minds, same paper", preheader: "This one was already on Rewind. Got another year?",
  status: "Already on Rewind", title: ["Someone beat you", "to this one."],
  lines: [hey(o.name, `${o.title} was already in the bag, so there was nothing to add. Still, thank you for sending it.`), "Another year or another subject from the same exam is just as useful to someone."],
  cta: { label: "Share a different paper", url: url("/upload") },
  why: "You're getting this because you uploaded a paper to Rewind.",
});
export const uploadImproved = (o: { name?: string | null; title: string; paperId?: string | null }): Email => ({
  kind: "update", art: "clean",
  subject: `You just made ${o.title} readable`, preheader: "Your clearer copy is the one everyone sees now.",
  status: "Clearer copy in use", done: true, title: ["The blurry one is gone.", "Yours is up."],
  lines: [hey(o.name, `${o.title} on Rewind now uses your copy. Everyone who opens it from today can actually read question 4.`)],
  cta: { label: "See it", url: o.paperId ? url(`/paper/${o.paperId}`) : SITE.url },
  why: "You're getting this because you uploaded a paper to Rewind.",
});
/** On the 2nd: everyone whose papers went live last month. */
export const heroMonth = (o: { name?: string | null; month: string; papers: number; helped: number; rank: number }): Email => ({
  kind: "update", art: "crown",
  subject: `${o.month}: ${o.rank <= 3 ? `you finished #${o.rank}` : `${s(o.papers, "paper")}, thanks to you`}`, preheader: `${s(o.papers, "paper")} went live because of you.`,
  status: `Your ${o.month} on Rewind`, title: o.rank <= 3 ? [`#${o.rank} on the leaderboard.`, o.rank === 1 ? "Crown's yours." : "That's the podium."] : [`${s(o.papers, "paper")}.`, "That's all you."],
  lines: [hey(o.name, `${s(o.papers, "paper")} you shared went live in ${o.month}. Students who never met you will open ${o.papers === 1 ? "it" : "them"} the night before their exam.`)],
  rows: [["Papers shared", String(o.papers)], ...(o.helped ? [["Downloaded so far", s(o.helped, "time")] as Row] : []), ["Place", `#${o.rank}`]],
  cta: { label: "See the leaderboard", url: url("/leaderboard") },
  note: "The board starts again from zero every month.",
  why: "You're getting this because papers you shared went live on Rewind.",
});
export const requestReceived = (o: { name?: string | null; title: string }): Email => ({
  kind: "update", art: "seek", steps: { items: ASKED, at: 1 },
  subject: `We're looking for it: ${o.title}`, preheader: "We'll email you either way, so no need to keep checking.",
  status: "Request received", done: true, title: ["Magnifying glass out.", "We're on it."],
  lines: [hey(o.name, "We'll look for this paper and email you either way, so there's no need to keep checking.")],
  rows: [["Looking for", o.title]],
  cta: { label: "See your requests", url: url("/account") },
  note: "A friend or a senior has it? Upload it and you'll have solved it faster than us.",
  why: "You're getting this because you asked Rewind for this paper.",
});
export const requestFound = (o: { name?: string | null; title: string; paperId: string }): Email => ({
  kind: "update", art: "chute",
  subject: `Found it: ${o.title}`, preheader: "The paper you asked for is on Rewind. Free to read.",
  status: "Request found", done: true, title: ["Special delivery.", "Your paper just landed."],
  lines: [hey(o.name, "The paper you asked for is on Rewind now, free to read and download.")],
  rows: [["Paper", o.title]],
  cta: { label: "Open the paper", url: url(`/paper/${o.paperId}`) },
  why: "You're getting this because you asked Rewind for this paper.",
});
export const requestNotFound = (o: { name?: string | null; title: string; reason?: string | null }): Email => ({
  kind: "update", art: "dog",
  subject: `About your request: ${o.title}`, preheader: "We looked, but couldn't find this one. Sorry.",
  status: "Not found", title: ["We looked everywhere.", "Even asked the dog."],
  lines: [hey(o.name, "We searched for the paper you asked for, but couldn't find a copy to put on Rewind. Sorry about that."),
    ...(o.reason ? [`A note from the team: ${o.reason}`] : []),
    "If you or a friend gets hold of it, sharing it helps every student after you."],
  rows: [["Paper", o.title]],
  cta: { label: "Share a paper", url: url("/upload") },
  why: "You're getting this because you asked Rewind for this paper.",
});

// ---- Account
export const welcome = (o: { name?: string | null }): Email => ({
  kind: "update", art: "door",
  subject: `Come in${first(o.name) ? `, ${first(o.name)}` : ""}. The papers are this way.`, preheader: "Every previous year paper, in one place. Free to read, always.",
  status: "Welcome to Rewind", title: ["Come on in.", "Seniors left their papers."],
  lines: [hey(o.name, "Rewind keeps previous year papers from school boards, universities, entrance exams and government jobs in one place. All of them are free to read.")],
  perks: { title: "Yours from today", items: [["Every paper, free to read", "No paywall, today or later."], ["Revi explains any question", "Step by step, in plain words."],
    ["Download for offline", "PDFs you can open without internet."], ["Ask for a missing paper", "We look for it and email you either way."]] },
  cta: { label: "Find your first paper", url: url("/papers") },
  sign: "Ritesh, who built Rewind",
  why: "You're getting this because you created a Rewind account.",
});
/** Once, the day after: they made an account but never typed the code (1 in 6 do). No code in it: those last 10 minutes. */
export const finishSignup = (o: { name?: string | null }): Email => ({
  kind: "update", art: "door",
  subject: "Your Rewind account is one step away", preheader: "Sign in and we'll send you a fresh code.",
  status: "Confirm your email", title: ["One step left.", "Then you're in."],
  lines: [hey(o.name, "Rewind is nearly ready for you. The code we emailed never got used."), "Sign in with this email and we'll send a new code. Or tap Continue with Google, which needs no code.", "Didn't sign up? Ignore this. We won't write again."],
  cta: { label: "Finish signing up", url: url("/account?mode=signin") },
  why: "You're getting this once, because this address was used to sign up on Rewind.",
});
export const passwordChanged = (o: { name?: string | null; at: number }): Email => ({
  kind: "essential", art: "stamp",
  subject: "Your Rewind password was changed", preheader: "Was it you? Then there's nothing to do.",
  status: "Password changed", done: true, title: ["New password.", "The old one's retired."],
  lines: [hey(o.name, `Your password was changed on ${time(o.at)}. Every other phone or computer you were signed in on will ask you to sign in again.`), "Was that you? Then you're all set. If it wasn't, change it now and only you will have it."],
  cta: { label: "It wasn't me", url: url("/account?mode=signin") },
  why: "You're getting this because it's about the safety of your account.",
});
export const accountPaused = (o: { name?: string | null; until: number | null }): Email => ({
  kind: "essential", art: "lock",
  subject: "Your Rewind account is paused", preheader: o.until ? `Until ${time(o.until)}.` : "You can write to us about it.",
  status: o.until ? `Paused until ${time(o.until)}` : "Paused until further notice", title: ["Your account is", "on pause."],
  lines: [hey(o.name, `We've paused your account because of how it was used. ${o.until ? `It opens again by itself on ${time(o.until)}.` : "You can't sign in for now."}`), "Papers are still free to read without signing in. If you think we got this wrong, reply to this email: a person will read it."],
  why: "You're getting this because it's about access to your account.",
});
export const accountBack = (o: { name?: string | null }): Email => ({
  kind: "essential", art: "back",
  subject: "You're back in", preheader: "Your Rewind account works again.",
  status: "Account open again", done: true, title: ["Pause over.", "Good to have you back."],
  lines: [hey(o.name, "Your Rewind account works again. Your saved papers are where you left them.")],
  cta: { label: "Sign in", url: url("/account?mode=signin") },
  why: "You're getting this because it's about access to your account.",
});
export const accountDeleted = (o: { name?: string | null }): Email => ({
  kind: "essential", art: "bye",
  subject: "Your Rewind account is deleted", preheader: "This is the last email you'll get from it.",
  status: "Account deleted", done: true, title: ["All gone.", "No hard feelings."],
  lines: [hey(o.name, "Your account, saved papers, Revi chats and notifications are deleted. This is the last email it will send you."), "Papers you shared stay up for other students, without your name. If you ever paid for Plus, that payment record is kept for tax and refunds."],
  note: "Didn't ask for this? Reply to this email. And if an exam sneaks up on you, papers are free to read without an account.",
  why: "You're getting this because your Rewind account was deleted.",
});
export const commentReply = (o: { name?: string | null; who: string; body: string; post: string; slug: string }): Email => ({
  kind: "update", art: "talk", quote: o.body.length > 220 ? `${o.body.slice(0, 217)}…` : o.body,
  subject: `${o.who} replied to your comment`, preheader: o.body.slice(0, 90),
  status: `On “${o.post}”`, title: ["Someone", "wrote back."],
  lines: [hey(o.name, `${o.who} replied to what you said:`)],
  cta: { label: "Read and reply", url: url(`/blog/${o.slug}`) },
  why: "You're getting this because you commented on a Rewind article.",
});
const ROLE: Record<string, string> = { admin: "run things with us: papers, requests, students and emails", reviewer: "check new papers before they go live", uploader: "add papers straight to Rewind", writer: "write for the blog" };
export const teamInvite = (o: { role: string }): Email => ({
  kind: "essential", art: "desk",
  subject: "You're on the Rewind team", preheader: "Sign in with this email to start.",
  status: `Added as ${o.role}`, done: true, title: ["Pull up a chair.", "You're on the team."],
  lines: [`You've been added to Rewind as ${/^[aeiou]/i.test(o.role) ? "an" : "a"} ${o.role}, so you can ${ROLE[o.role] || "help run Rewind"}.`, "Sign in with this email address, by Google or with a code, and the team page opens for you."],
  cta: { label: "Open the team page", url: url("/admin") },
  note: "Weren't expecting this? Ignore it, and nothing happens.",
  why: "You're getting this because someone at Rewind added this email to the team.",
});
/** A marketing email to one student (which one: lib/mailFeed). */
export const weekly = (w: Weekly, o: { name?: string | null } = {}): Email => {
  const n = w.made ? "" : first(o.name), [a, ...more] = w.lines;
  const lines = [n ? `${n}, ${a}` : a.charAt(0).toUpperCase() + a.slice(1), ...more], cta = { label: w.cta, url: url(w.path) };
  const e = { kind: "update" as const, subject: w.subject, preheader: w.preheader, status: "", title: ["", ""] as [string, string], why: "At most two of these a week, because you have a Rewind account." };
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
/** What a student wrote on the Contact page, to our own inbox; a reply goes straight to them. */
export const contactNote = (o: { name?: string | null; body: string }): Email => ({
  kind: "essential", art: "letter", quote: o.body,
  subject: `${o.name || "A student"}: ${o.body.replace(/\s+/g, " ").slice(0, 60)}`, preheader: "Reply to this email and it goes to them.",
  status: "From the Contact page", title: ["A message from", first(o.name) || "a student."],
  lines: ["Reply to this email and it goes straight to them."],
  why: "Written on rewindpyq.com/contact by someone signed in.",
});
/** To the student, right after. */
export const supportReply = (): Email => ({
  kind: "essential", art: "letter",
  subject: "We've got your message", preheader: "A real person will reply within 2 working days.",
  status: "Message received", done: true, title: ["Your letter landed.", "A real person will reply."],
  lines: ["We read every message and reply within 2 working days.", "If it's about a paper, its link helps us move faster. Just reply to this email with it."],
  sign: "Team Rewind",
  why: "This is an automatic reply to your message to Rewind.",
});

/** Every email with sample details, for previews and tests. */
const N = "Ritesh Kumar", UP = Date.parse("2027-01-03T13:19:00Z"), PAY = "pay_Rk29XyQ81mNp";
export const SAMPLES: Record<string, Email> = {
  welcome: welcome({ name: N }),
  "finish-signup": finishSignup({ name: N }), "code-signup": codeEmail({ kind: "signup", code: "482913" }), "code-sign-in": codeEmail({ kind: "magic", code: "482913" }), "code-reset": codeEmail({ kind: "recovery", code: "482913" }), "code-reset-hi": codeEmail({ kind: "recovery", code: "482913", hi: true }), "code-admin": codeEmail({ kind: "admin", code: "482913" }),
  "password-changed": passwordChanged({ name: N, at: UP }), "account-paused": accountPaused({ name: N, until: UP }), "account-back": accountBack({ name: N }), "account-deleted": accountDeleted({ name: N }),
  "plus-on": plusOn({ name: N, plan: "Monthly", amount: 29, until: UP, payId: PAY }), "plus-more": plusMore({ name: N, plan: "Exam pass", amount: 79, until: UP, payId: PAY }), "plus-failed": plusFailed({ name: N, plan: "Exam pass", amount: 79 }),
  "plus-ending": plusEnding({ name: N, plan: "Monthly", until: UP }), "plus-last-day": plusLastDay({ name: N, until: UP }), "plus-ended": plusEnded({ name: N }), "plus-back": plusBack({ name: N }), "plus-refund": plusRefund({ name: N, plan: "Monthly", amount: 29, payId: PAY }),
  "upload-received": uploadReceived({ name: N, title: "BCA Sem 4 Software Engineering 2025.pdf" }), "paper-live": paperLive({ name: N, title: "Software Engineering", detail: "SKMU · BCA · 2025", paperId: "x", rank: 3 }),
  "upload-declined": uploadDeclined({ name: N, title: "IMG_2041.jpg", reason: "Part of the page was cut off in the photo." }), "upload-duplicate": uploadDuplicate({ name: N, title: "Software Engineering 2025", paperId: "x" }), "upload-improved": uploadImproved({ name: N, title: "Software Engineering 2025", paperId: "x" }),
  "hero-month": heroMonth({ name: N, month: "December", papers: 14, helped: 212, rank: 1 }),
  "request-received": requestReceived({ name: N, title: "Computer Graphics 2025, SKMU BCA" }), "request-found": requestFound({ name: N, title: "SKMU BCA Computer Graphics 2025", paperId: "x" }), "request-not-found": requestNotFound({ name: N, title: "Sanskrit Ba 2026 · SKMU · Semester 1", reason: "The university hasn't released this one yet." }),
  "comment-reply": commentReply({ name: N, who: "Priya S.", body: "Same here! I solved 2019 to 2023 for Maths and three questions came back almost word for word.", post: "How to use old papers", slug: "x" }),
  "team-invite": teamInvite({ role: "reviewer" }), support: supportReply(), "contact-note": contactNote({ name: N, body: "The 2023 Physics paper opens as a blank page on my phone. Can you check?" }),
  ...Object.fromEntries(WEEKLY.map((w) => [`weekly-${w.id}`, weekly(w, { name: N })])),
};
