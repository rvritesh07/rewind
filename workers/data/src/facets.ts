type Row = Record<string, unknown>;
// just what this needs of D1 (so the site's tests can run it with a stand-in)
type Db = { prepare(sql: string): unknown; batch(list: unknown[]): Promise<{ results?: unknown[] }[]> };

// The finder's catalog: one row per board/class/subject/year/session with its number of papers — the same rows, in the
// same order, as grouping the paper_catalog view (tests compared all 8,238 rows), at about a quarter of the reads:
// the papers are counted on their own (~8k rows), then named from the small tables read whole (~5k rows), instead of
// the view looking up each paper's subject, class, board and category (~50k rows a call).
const FACET_COLS = ["category_id", "body_id", "body", "body_short", "body_hi", "program_id", "program", "program_hi", "subject_id", "subject", "subject_hi", "year", "variant"];
const sqlRank = (v: unknown) => (v === null || v === undefined ? 0 : typeof v === "number" ? 1 : 2); // SQLite: NULL, then numbers, then text
export async function facets(db: Db) {
  const [n, s, g, b, c] = (await db.batch([
    db.prepare("SELECT subject_id, year, variant, COUNT(*) AS n FROM papers WHERE published GROUP BY subject_id, year, variant"),
    db.prepare("SELECT id, program_id, name, name_hi FROM subjects WHERE active"),
    db.prepare("SELECT id, body_id, name, name_hi FROM programs WHERE active"),
    db.prepare("SELECT id, category_id, name, short_name, name_hi FROM bodies WHERE active"),
    db.prepare("SELECT id FROM categories WHERE active"),
  ])).map((r) => (r.results || []) as Row[]);
  const S = new Map(s.map((x) => [x.id, x])), G = new Map(g.map((x) => [x.id, x])), B = new Map(b.map((x) => [x.id, x])), C = new Set(c.map((x) => x.id));
  const out: Row[] = [];
  for (const a of n) {
    const sub = S.get(a.subject_id), prog = sub && G.get(sub.program_id), body = prog && B.get(prog.body_id);
    if (!body || !C.has(body.category_id)) continue; // switched off somewhere above, as the view's joins drop it
    out.push({ category_id: body.category_id, body_id: body.id, body: body.name, body_short: body.short_name ?? body.name, body_hi: body.name_hi,
      program_id: prog.id, program: prog.name, program_hi: prog.name_hi, subject_id: sub.id, subject: sub.name, subject_hi: sub.name_hi, year: a.year, variant: a.variant, n: a.n });
  }
  return out.sort((x, y) => { // GROUP BY's order: by each column in turn
    for (const k of FACET_COLS) { const p = x[k], q = y[k]; if (p === q) continue; const d = sqlRank(p) - sqlRank(q); if (d) return d; return (p as string) < (q as string) ? -1 : 1; }
    return 0;
  });
}
