// Recently viewed on the account (app/api/recent): what every device of a signed-in student sends in, merged into one
// list. Kept in plain code (no browser, no database) so it can be tested. Times are the devices' own clocks.
export const RECENT_TABLE = "CREATE TABLE IF NOT EXISTS user_recent (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))";
export type RPaper = { id: string; title: string; sub: string; at: number; b?: string; g?: string; l?: string };
export type RSearch = { q: string; at: number };
export type RStore = { p: RPaper[]; s: RSearch[]; c: number }; // c: when history was last cleared (older items stay gone)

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

/** Papers a device removed one by one: they must go from the account's copy too, or the merge brings them back. */
export function cleanIds(x: unknown): string[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 30).flatMap((v) => (UUID.test(String(v)) ? [String(v).toLowerCase()] : []));
}

/** Newest first, one entry per paper / search, nothing from before the last clear; 12 papers and 6 searches at most. */
export function mergeRecent(had: RStore, p: RPaper[], s: RSearch[], clearedAt = 0, drop: string[] = []): RStore {
  const c = Math.max(had.c || 0, clearedAt);
  const gone = new Set(drop);
  const pick = <T extends { at: number }>(xs: T[], key: (x: T) => string, n: number) => {
    const seen = new Set<string>();
    return xs.filter((x) => x.at > c).sort((a, b) => b.at - a.at).filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, n);
  };
  return { p: pick([...p, ...had.p].filter((x) => !gone.has(x.id)), (x) => x.id, 12), s: pick([...s, ...had.s], (x) => x.q.toLowerCase(), 6), c };
}
