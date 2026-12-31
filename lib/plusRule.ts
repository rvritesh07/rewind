const DAY = 86400_000;
export type PlusRow = { until: string; warned: string | null; ended_mail: string | null };
/** Which Plus email is due for this student now: 3 days before the end, on the last day, when it has ended, and once a
 *  week later. Each goes once per end date (`warned` and `ended_mail` keep "<until>" and then "<until>|last" / "|back").
 *  The windows are wider than a day, so a missed run is caught up by the next one. */
export function plusMail(r: PlusRow, now = Date.now()): "ending" | "last" | "ended" | "back" | null {
  const left = Date.parse(r.until) - now, warned = r.warned || "", over = r.ended_mail || "";
  if (left > DAY && left <= 3 * DAY) return warned.startsWith(r.until) ? null : "ending";
  if (left > 0 && left <= DAY) return warned === `${r.until}|last` ? null : "last";
  if (left <= 0 && left > -3 * DAY) return over.startsWith(r.until) ? null : "ended";
  if (left <= -7 * DAY && left > -10 * DAY) return over === `${r.until}|back` ? null : "back";
  return null;
}

// How long Plus lasts, from the payments that still stand (paid, not refunded, not lost in a dispute). Each payment
// adds its plan's days, starting when it was paid or when the time already bought runs out, whichever is later — so
// refunding one payment takes exactly its days away, and refunding the only one ends Plus at once.
export type PaidRow = { at: string; days: number };
export function plusEnd(rows: PaidRow[]): number {
  let until = 0;
  for (const r of [...rows].sort((a, b) => a.at.localeCompare(b.at))) {
    const t = Date.parse(r.at.includes("T") ? r.at : `${r.at.replace(" ", "T")}Z`);
    if (!Number.isFinite(t)) continue;
    until = Math.max(until, t) + r.days * 86400_000;
  }
  return until;
}
