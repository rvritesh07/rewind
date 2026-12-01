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
