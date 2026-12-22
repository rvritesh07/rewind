import { WEEKLY, type Weekly } from "./voice";

// Which weekly emails there are and in what order they go out (Admin → Emails shows this as the feed; lib/digest sends
// from it). The ready-made ones live in lib/voice; this is what the admin changed: deleted, made, moved to the front,
// and the day each was last sent. The order needs no calendar: pinned first, then never sent, then longest ago.
export type MailState = { gone: string[]; made: Weekly[]; sent: Record<string, string>; next?: string; run?: { day: string; id: string } };
export const EMPTY: MailState = { gone: [], made: [], sent: {} };
export const MAX_MADE = 60;

export const allMails = (s: MailState): Weekly[] => [...s.made, ...WEEKLY];
export function queue(s: MailState): Weekly[] {
  const rank = (w: Weekly) => (w.id === s.next ? "" : s.sent[w.id] ? `2${s.sent[w.id]}` : "1");
  return allMails(s).filter((w) => !s.gone.includes(w.id)).sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0)); // equal ranks keep the list's order
}
/** The email a run on `day` sends: the one asked for, else the one already going out that day (a long list takes several
 *  runs), else the front of the queue. */
export function pick(s: MailState, day: string, id?: string): Weekly | undefined {
  const q = queue(s); if (id) return q.find((w) => w.id === id);
  return (s.run?.day === day ? q.find((w) => w.id === s.run!.id) : undefined) || q[0];
}
/** After an email went out: it moves to the back, and is no longer "next". */
export const markSent = (s: MailState, id: string, day: string): MailState => ({ ...s, sent: { ...s.sent, [id]: day }, next: s.next === id ? undefined : s.next, run: { day, id } });

/** The next `n` Sundays in India (today too, until its 5.30pm send), as YYYY-MM-DD. */
export function sundays(n: number, at = new Date()): string[] {
  const ist = new Date(at.getTime() + 5.5 * 3600_000), late = ist.getUTCHours() * 60 + ist.getUTCMinutes() >= 17 * 60 + 30;
  const add = ist.getUTCDay() === 0 && late ? 7 : (7 - ist.getUTCDay()) % 7;
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + add + i * 7)).toISOString().slice(0, 10));
}

const HEX = /^#[0-9a-f]{6}$/i, PIC = /^r2\/notify\/[0-9a-f-]{36}\.jpg$/;
const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** A new email from the admin's form, checked; or why it can't be saved. */
export function cleanMail(b: Record<string, unknown>, id: string): Weekly | string {
  const subject = text(b.subject, 80), line = text(b.line, 160), cta = text(b.cta, 30);
  if (!subject || !line || !cta) return "Add a subject, a line and a button.";
  const pic = String(b.pic || ""); if (!PIC.test(pic)) return "The picture didn't upload. Try again.";
  const hex = (["bg", "ink", "btn", "btnInk"] as const).map((k) => String(b[k])); if (!hex.every((h) => HEX.test(h))) return "Those colours don't look right.";
  let path = "/papers"; try { const u = new URL(String(b.path || "/papers"), "https://x.invalid"); if (u.host !== "x.invalid" && !/(^|\.)rewindpyq\.com$/i.test(u.host)) return "The button must open a page on Rewind."; path = u.pathname + u.search; } catch { return "That link doesn't look right."; }
  return { id, made: true, subject, preheader: text(b.preheader, 120) || line, lines: [line], cta, path, poster: { src: `/api/push/image?p=${encodeURIComponent(pic)}`, bg: hex[0], ink: hex[1], btn: hex[2], btnInk: hex[3], alt: text(b.alt, 300) || subject } };
}
