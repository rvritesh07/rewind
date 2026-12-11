// Recently viewed on the account (app/api/recent): what every device of a signed-in student sends in, merged into one
// list. Kept in plain code (no browser, no database) so it can be tested. Times are the devices' own clocks.
export const RECENT_TABLE = "CREATE TABLE IF NOT EXISTS user_recent (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))";
export type RPaper = { id: string; title: string; sub: string; at: number; b?: string; g?: string; l?: string };
export type RSearch = { q: string; at: number };
// c: when history was last cleared (older items stay gone). d: papers removed one by one, each with the time of the view
// that was removed, so a device still holding that view can't send it back (a newer view of the paper still shows)
export type RStore = { p: RPaper[]; s: RSearch[]; c: number; d?: Record<string, number> };
export type RDrop = { id: string; at: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (x: unknown, n: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, n) : "");
const time = (x: unknown) => { const n = Math.floor(Number(x)); return Number.isFinite(n) && n > 0 ? n : 0; };

/** What came from a device (untrusted): only well-formed items survive. */
export function cleanPapers(x: unknown): RPaper[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 30).flatMap((r) => {
    if (!r || typeof r !== "object" || !UUID.test(String(r.id))) return [];
    const p: RPaper = { id: String(r.id).toLowerCase(), title: str(r.title, 160) || "Question paper", sub: str(r.sub, 160), at: time(r.at) };
    for (const k of ["b", "g", "l"] as const) { const v = str(r[k], 60); if (v) p[k] = v; }
    return [p];
  });
}
export function cleanSearches(x: unknown): RSearch[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 30).flatMap((r) => { const q = str(r?.q, 80); return q.length >= 2 ? [{ q, at: time(r?.at) }] : []; });
}

/** Papers a device removed one by one ({ id, at }, or a bare id from an older page): they must go from the account's
 *  copy too, or the merge brings them back. at 0: the time the account has for that paper. */
export function cleanDrops(x: unknown): RDrop[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 30).flatMap((v) => {
    const id = String(v && typeof v === "object" ? (v as { id?: unknown }).id : v);
    return UUID.test(id) ? [{ id: id.toLowerCase(), at: v && typeof v === "object" ? time((v as { at?: unknown }).at) : 0 }] : [];
  });
}
/** The removed papers as stored on the account (untrusted too: it is JSON written by this code, but read back). */
export function cleanGone(x: unknown): Record<string, number> {
  if (!x || typeof x !== "object") return {};
  return Object.fromEntries(Object.entries(x).flatMap(([id, at]) => (UUID.test(id) && time(at) ? [[id.toLowerCase(), time(at)]] : [])).slice(0, 30));
}

/** Newest first, one entry per paper / search, nothing from before the last clear and no paper view that was removed;
 *  12 papers and 6 searches at most (and the 30 newest removals). now: for a removal the account has no time for. */
export function mergeRecent(had: RStore, p: RPaper[], s: RSearch[], clearedAt = 0, drop: RDrop[] = [], now = Date.now()): RStore {
  const c = Math.max(had.c || 0, clearedAt);
  const d: Record<string, number> = { ...had.d };
  for (const x of drop) d[x.id] = Math.max(d[x.id] || 0, x.at || had.p.find((y) => y.id === x.id)?.at || now);
  const gone = Object.fromEntries(Object.entries(d).filter(([, at]) => at > c).sort((a, b) => b[1] - a[1]).slice(0, 30));
  const pick = <T extends { at: number }>(xs: T[], key: (x: T) => string, n: number) => {
    const seen = new Set<string>();
    return xs.filter((x) => x.at > c).sort((a, b) => b.at - a.at).filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, n);
  };
  return { p: pick([...p, ...had.p].filter((x) => x.at > (gone[x.id] || 0)), (x) => x.id, 12), s: pick([...s, ...had.s], (x) => x.q.toLowerCase(), 6), c, d: gone };
}
