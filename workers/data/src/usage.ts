// Where D1's daily "rows read" go (free plan: 5 million a day; over it, every read fails until 00:00 UTC).
// Each request's queries are counted under a short label ("rpc:search_papers_v2", "q:SELECT crawl_items", "sync"…)
// and added to d1_usage (one row per day and label) about once a minute. The crawler reads today's total and stops
// early when the day's reads near the limit, so the website itself never runs out.
type Tally = { reads: number; writes: number; calls: number };
const pending = new Map<string, Tally>();
let lastFlush = Date.now();
const real = new WeakMap<object, D1PreparedStatement>();

export const day = () => new Date().toISOString().slice(0, 10);
export function note(tag: string, reads = 0, writes = 0) {
  const t = pending.get(tag) || { reads: 0, writes: 0, calls: 0 };
  t.reads += reads || 0; t.writes += writes || 0; t.calls++; pending.set(tag, t);
}

/** env.DB with every query counted under `tag()` (read when the query finishes, so it can be set after parsing). */
export function tracked(db: D1Database, tag: () => string): D1Database {
  const wrap = (st: D1PreparedStatement): D1PreparedStatement => {
    const p = new Proxy(st, {
      get(t, k) {
        if (k === "bind") return (...a: unknown[]) => wrap(t.bind(...a));
        if (k === "all" || k === "run") return async () => { const r = await (t as unknown as Record<string, () => Promise<D1Result>>)[k](); note(tag(), r.meta?.rows_read, r.meta?.rows_written); return r; };
        if (k === "first") return async (col?: string) => {
          const r = await t.all<Record<string, unknown>>(); note(tag(), r.meta?.rows_read, r.meta?.rows_written);
          const row = r.results?.[0] ?? null; return col ? (row ? row[col] ?? null : null) : row;
        };
        const v = Reflect.get(t, k, t); return typeof v === "function" ? v.bind(t) : v;
      },
    });
    real.set(p, st); return p;
  };
  return new Proxy(db, {
    get(t, k) {
      if (k === "prepare") return (sql: string) => wrap(t.prepare(sql));
      if (k === "batch") return async (list: D1PreparedStatement[]) => {
        const res = await t.batch(list.map((s) => real.get(s as object) || s));
        let r = 0, w = 0; for (const x of res) { r += x.meta?.rows_read || 0; w += x.meta?.rows_written || 0; }
        note(tag(), r, w); return res;
      };
      const v = Reflect.get(t, k, t); return typeof v === "function" ? v.bind(t) : v;
    },
  });
}

/** Adds the counts so far to d1_usage (at most once a minute unless forced). Never throws. */
export async function flush(db: D1Database, force = false) {
  if (!pending.size || (!force && Date.now() - lastFlush < 60_000)) return;
  lastFlush = Date.now(); const d = day(); const items = [...pending.entries()]; pending.clear();
  try {
    await db.prepare("CREATE TABLE IF NOT EXISTS d1_usage (day TEXT NOT NULL, tag TEXT NOT NULL, reads INTEGER NOT NULL DEFAULT 0, writes INTEGER NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, tag))").run();
    await db.batch(items.map(([tag, t]) => db.prepare("INSERT INTO d1_usage (day, tag, reads, writes, calls) VALUES (?, ?, ?, ?, ?) ON CONFLICT (day, tag) DO UPDATE SET reads = reads + excluded.reads, writes = writes + excluded.writes, calls = calls + excluded.calls")
      .bind(d, tag.slice(0, 80), Math.round(t.reads), Math.round(t.writes), t.calls)));
  } catch (e) { console.error("usage flush", (e as Error).message); }
}

/** A short label for a /q request: what its first statement does, and to which table ("SELECT crawl_items"). */
export function sqlTag(sql: string) {
  const s = String(sql || "").replace(/\s+/g, " ").trim();
  const op = (s.match(/^(\w+)/)?.[1] || "?").toUpperCase();
  const tbl = s.match(/\b(?:FROM|INTO|UPDATE)\s+([a-z_][a-z0-9_]*)/i)?.[1] || "?";
  return `${op} ${tbl}`;
}
