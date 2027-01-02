import type { Stats } from "./stats";
// Plain sentences drawn from the numbers, most useful first. to: where in the admin to act on it.
export type Insight = { t: string; to: string };
type Row = Record<string, unknown>;
const num = (x: unknown) => Number(x || 0), pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0), one = (n: number, w: string) => `${n.toLocaleString("en-IN")} ${w}${n === 1 ? "" : "s"}`;
export function insights(s: Pick<Stats, "days" | "limit" | "since" | "prev"> & Record<string, unknown>): Insight[] {
  const rows = (k: string) => (Array.isArray(s[k]) ? (s[k] as Row[]) : []), out: Insight[] = [];
  const h = rows("hit")[0] || {}, hit = num(h.students), could = num(h.could);
  if (hit >= 5) out.push({ t: `${one(hit, "student")} used up all ${s.limit} free downloads in a day. ${num(h.paid) ? `${num(h.paid)} of them paid` : "None of them paid"}${could >= 5 ? `, and ${num(h.back)} of ${could} came back on another day` : ""}.`, to: "stats?view=money" });
  const m = rows("missing")[0]; if (m && num(m.n) >= 3) out.push({ t: `“${m.k}” was searched ${num(m.n)} times and we don't have it.`, to: "stats?view=searches" });
  const dl = rows("dl").filter((r) => String(r.d) >= s.since).reduce((a, r) => a + num(r.n), 0), c = rows("classes")[0];
  if (c && dl >= 20 && pct(num(c.n), dl) >= 20) out.push({ t: `${c.k} is ${pct(num(c.n), dl)}% of all downloads.`, to: "stats?view=papers" });
  const now = rows("signups").filter((r) => String(r.d) >= s.since).reduce((a, r) => a + num(r.n), 0), was = rows("signups").filter((r) => String(r.d) < s.since).reduce((a, r) => a + num(r.n), 0);
  if (was >= 10 && Math.abs(now - was) / was >= 0.15) out.push({ t: `New accounts are ${now > was ? "up" : "down"} ${Math.round((Math.abs(now - was) / was) * 100)}% on the ${s.days} days before (${now} against ${was}).`, to: "stats" });
  const src = new Map<string, number>(); for (const r of rows("visits")) if (r.kind === "src" && String(r.d) >= s.since) src.set(String(r.k), (src.get(String(r.k)) || 0) + num(r.n));
  const all = [...src.values()].reduce((a, n) => a + n, 0), top = [...src].sort((a, b) => b[1] - a[1])[0];
  if (top && all >= 50) out.push({ t: `${top[0]} brings ${pct(top[1], all)}% of visits.`, to: "stats?view=audience" });
  const ph = num(rows("phones")[0]?.n), ppl = num(rows("people")[0]?.n); if (ppl >= 100 && pct(ph, ppl) < 10) out.push({ t: `Only ${ph} of ${ppl.toLocaleString("en-IN")} accounts have notifications on.`, to: "notify" });
  return out;
}
