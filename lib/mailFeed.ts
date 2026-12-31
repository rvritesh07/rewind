import { festivalOn, momentOf, seasonsOn } from "./moments";
import { WEEKLY, type Weekly } from "./voice";

// Which marketing emails there are and in what order they go out (Admin → Emails shows this as the feed; lib/digest sends
// from it). The ready-made ones live in lib/voice; this is what changed since: deleted, made, moved to the front,
// the day each was last sent, and what Rewind wrote itself (lib/mailWriter). Which one a day gets: plan().
export type MailState = { gone: string[]; made: Weekly[]; sent: Record<string, string>; next?: string; run?: { day: string; id: string } };
export const EMPTY: MailState = { gone: [], made: [], sent: {} };
export const MAX_MADE = 60;

/** An edited ready-made email is kept in `made` under its own id and takes the original's place. */
export const allMails = (s: MailState): Weekly[] => [...s.made.filter((m) => !WEEKLY.some((w) => w.id === m.id)), ...WEEKLY.map((w) => s.made.find((m) => m.id === w.id) || w)];
/** Saves an email: over the one with its id, or as a new one at the front. */
export const keep = (s: MailState, m: Weekly): MailState => ({ ...s, made: s.made.some((x) => x.id === m.id) ? s.made.map((x) => (x.id === m.id ? m : x)) : [m, ...s.made] });
const DAY = 86400_000, days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY;
/** The drawing an email uses (one without a drawing counts as its own). */
export const artOf = (w: Weekly) => w.poster?.src.match(/\/email\/d\/([\w-]+)\.gif/)?.[1] || w.id;
/** Not sent yet, or so long ago that it's new again. */
export const fresh = (s: MailState, w: Weekly, day: string) => !s.sent[w.id] || days(s.sent[w.id], day) >= 300;
/** Drawings of the last `n` emails before `day`, newest first. */
export const lately = (s: MailState, n: number) => { const all = allMails(s); return Object.entries(s.sent).sort((a, b) => b[1].localeCompare(a[1])).slice(0, n).map(([id]) => all.find((w) => w.id === id)).filter((w): w is Weekly => !!w); };
/** Which email each of `on` (send days, in order) gets: the admin's pick, then a festival that's close, then one the admin
 *  made, then a fresh one, every other time about the season (exams, monsoon…), and never a drawing used in the last twelve
 *  while there's another. Only when nothing fresh is left does the one sent longest ago come round again. */
export function plan(s: MailState, on: string[]): Weekly[] {
  const pool = allMails(s).filter((w) => !w.on && !s.gone.includes(w.id)), out: Weekly[] = [], before = lately(s, 12);
  for (const day of on) {
    const fest = festivalOn(day), now = seasonsOn(day).map((m) => m.id), past = [...out].reverse().concat(before);
    const left = pool.filter((w) => !out.includes(w)), arts = new Set(past.slice(0, 12).map(artOf));
    const fits = left.filter((w) => !w.season || w.season === fest?.id || now.includes(w.season)), ok = fits.filter((w) => fresh(s, w, day)), other = ok.filter((w) => !arts.has(artOf(w)));
    const isSeason = (w?: Weekly) => !!w?.season && !!momentOf(w.season)?.from;
    const w = left.find((x) => x.id === s.next)
      || (fest && !past.slice(0, 2).some((x) => x.season === fest.id) ? ok.find((x) => x.season === fest.id) : undefined)
      || ok.find((x) => x.made && !x.auto && !s.sent[x.id] && !WEEKLY.some((y) => y.id === x.id))
      || (isSeason(past[0]) ? undefined : other.find(isSeason)) || other.find((x) => !x.season) || other[0] || ok[0]
      || [...(fits.length ? fits : left)].sort((x, y) => (s.sent[x.id] || "").localeCompare(s.sent[y.id] || ""))[0];
    if (!w) break; out.push(w);
  }
  return out;
}
/** The ones with a day of their own (a festival), from `day` on, soonest first. They never wait in the queue. */
export const dated = (s: MailState, day: string) => allMails(s).filter((w) => w.on && w.on >= day && !s.gone.includes(w.id)).sort((a, b) => a.on!.localeCompare(b.on!));
/** The email a run on `day` sends: the one asked for, else the one already going out that day, else the day's own. */
export function pick(s: MailState, day: string, id?: string): Weekly | undefined {
  const live = allMails(s).filter((w) => !s.gone.includes(w.id) && (!w.on || w.on >= day)); if (id) return live.find((w) => w.id === id);
  return (s.run?.day === day ? live.find((w) => w.id === s.run!.id && !w.on) : undefined) || plan(s, [day])[0];
}
/** The day a run began. A long list takes a few days (Cloudflare limits a day's emails), so the same email sent within
 *  three days carries on with the people it missed instead of starting again. */
export const runDay = (s: MailState, id: string, day: string) => (s.run?.id === id && Date.parse(day) - Date.parse(s.run.day) <= 3 * 86400_000 ? s.run.day : day);
/** After an email went out: it moves to the back, and is no longer "next". */
export const markSent = (s: MailState, id: string, day: string): MailState => ({ ...s, sent: { ...s.sent, [id]: day }, next: s.next === id ? undefined : s.next, run: { day: runDay(s, id, day), id } });

/** The weekly emails go out on these days in India: Sunday and Wednesday, 5.30pm. */
export const EMAIL_DAYS = [0, 3];
/** The next `n` email days (today too, until its 5.30pm send), as YYYY-MM-DD. */
export function sendDays(n: number, at = new Date()): string[] {
  const d = new Date(at.getTime() + 5.5 * 3600_000); if (d.getUTCHours() * 60 + d.getUTCMinutes() >= 17 * 60 + 30) d.setUTCDate(d.getUTCDate() + 1);
  const out: string[] = [];
  for (; out.length < n; d.setUTCDate(d.getUTCDate() + 1)) if (EMAIL_DAYS.includes(d.getUTCDay())) out.push(d.toISOString().slice(0, 10));
  return out;
}

const HEX = /^#[0-9a-f]{6}$/i, PIC = /^r2\/notify\/[0-9a-f-]{36}\.jpg$/;
const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** An email from the admin's form, checked; or why it can't be saved. `old`: the one being edited, whose poster stays
 *  when no new picture came. */
export function cleanMail(b: Record<string, unknown>, id: string, old?: Weekly): Weekly | string {
  const subject = text(b.subject, 80), lines = String(b.line ?? "").split("\n").map((l) => text(l, 160)).filter(Boolean).slice(0, 5), cta = text(b.cta, 30);
  if (!subject || !lines.length || !cta) return "Add a subject, a line and a button.";
  const pic = String(b.pic || ""); if (pic ? !PIC.test(pic) : !old) return "The picture didn't upload. Try again.";
  const hex = (["bg", "ink", "btn", "btnInk"] as const).map((k) => String(b[k])); if (pic && !hex.every((h) => HEX.test(h))) return "Those colours don't look right.";
  let path = "/papers"; try { const u = new URL(String(b.path || "/papers"), "https://x.invalid"); if (u.host !== "x.invalid" && !/(^|\.)rewindpyq\.com$/i.test(u.host)) return "The button must open a page on Rewind."; path = u.pathname + u.search; } catch { return "That link doesn't look right."; }
  const base = { id, made: true, subject, preheader: lines[0], lines, cta, path, ...(old?.on ? { on: old.on } : {}), ...(old?.season ? { season: old.season } : {}) };
  const head = String(b.head ?? "").split("\n").map((l) => text(l, 40)).filter(Boolean).slice(0, 3).join("\n"); // a drawn one's headline is words, so it can change on its own
  if (!pic) return { ...base, draw: old!.draw, poster: old!.poster?.head && head ? { ...old!.poster, head } : old!.poster };
  const d = b.draw as Record<string, unknown> | undefined, draw = d && /^[a-z]{2,12}$/.test(String(d.style)) ? { style: String(d.style), big: String(d.big ?? "").slice(0, 120), small: String(d.small ?? "").slice(0, 300) } : undefined;
  return { ...base, draw, poster: { src: `/api/push/image?p=${encodeURIComponent(pic)}`, bg: hex[0], ink: hex[1], btn: hex[2], btnInk: hex[3], alt: text(b.alt, 300) || subject } };
}
