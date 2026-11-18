// Rewind data service (Cloudflare Worker + D1). Each endpoint returns exactly what the matching Supabase database
// function returns, so the website can switch between the two without noticing:  POST /rpc/<name>  {args}  → JSON.
// Read-only: only SELECTs run here. Public data only (published papers on switched-on boards/courses/subjects).
interface Env { DB: D1Database }
type Row = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BOOLS = ["memory_based", "has_solutions", "published", "has_content", "verified", "active"];
// Postgres gives true/false and full timestamps; SQLite stores 1/0 — turn them back so the site sees the same thing
const fix = (r: Row) => { for (const k of BOOLS) if (k in r && r[k] !== null) r[k] = !!r[k]; return r; };
const rows = async (s: D1PreparedStatement) => ((await s.all<Row>()).results || []).map(fix);
const CAT = "SELECT * FROM paper_catalog";

// pg_trgm-like closeness of a typed word to the best word in a text (0..1), for small typos: "phisics" ≈ "physics"
const tri = (w: string) => { const s = `  ${w} `; const t = new Set<string>(); for (let i = 0; i < s.length - 2; i++) t.add(s.slice(i, i + 3)); return t; };
function wordSim(tok: string, text: string) {
  const a = tri(tok); let best = 0;
  for (const w of text.split(/\s+/)) { if (!w) continue; const b = tri(w); let n = 0; for (const x of a) if (b.has(x)) n++; const sim = n / (a.size + b.size - n); if (sim > best) best = sim; }
  return best;
}

async function search(db: D1Database, a: Row) {
  const where: string[] = ["published"]; const bind: unknown[] = [];
  const eq = (col: string, v: unknown, ok = true) => { if (v !== null && v !== undefined && v !== "" && ok) { where.push(`${col} = ?`); bind.push(v); } };
  eq("category_id", a.p_category); eq("body_id", a.p_body, UUID.test(String(a.p_body))); eq("program_id", a.p_program, UUID.test(String(a.p_program)));
  eq("subject_id", a.p_subject, UUID.test(String(a.p_subject))); eq("year", a.p_year ? Number(a.p_year) : null); eq("variant", a.p_variant);
  const limit = Math.min(Math.max(Number(a.p_limit) || 24, 1), 100), offset = Math.max(Number(a.p_offset) || 0, 0);
  const toks = String(a.p_q || "").toLowerCase().trim().split(/\s+/).map((t) => t.replace(/[%_"]/g, "")).filter(Boolean);
  const order = "ORDER BY year DESC, body_short, program, subject, variant";
  if (!toks.length) return rows(db.prepare(`${CAT} WHERE ${where.join(" AND ")} ${order} LIMIT ? OFFSET ?`).bind(...bind, limit, offset));
  // 1) exact "contains" for every word (fast: the trigram index narrows it down first)
  const long = toks.filter((t) => t.length >= 3), short = toks.filter((t) => t.length < 3);
  const ftsQ = long.map((t) => `"${t}"`).join(" AND ");
  const exactWhere = [...where, ...short.map(() => "search LIKE ?")];
  const exactBind = [...bind, ...short.map((t) => `%${t}%`)];
  const sql = long.length ? `${CAT} WHERE id IN (SELECT id FROM paper_fts WHERE paper_fts MATCH ?) AND ${exactWhere.join(" AND ")}` : `${CAT} WHERE ${exactWhere.join(" AND ")}`;
  const exact = await rows(db.prepare(`${sql} ${order} LIMIT ? OFFSET ?`).bind(...(long.length ? [ftsQ] : []), ...exactBind, limit, offset));
  if (exact.length || !toks.some((t) => t.length >= 4 && !/^\d+$/.test(t))) return exact;
  // 2) nothing exact: allow small typos in longer words, like the Supabase search does (closeness ≥ 0.45)
  const pool = await rows(db.prepare(`${CAT} WHERE ${where.join(" AND ")}`).bind(...bind));
  const scored = pool.map((r) => {
    const text = String(r.search); let score = 0;
    for (const t of toks) {
      if (t.length >= 4 && !/^\d+$/.test(t)) { if (text.includes(t)) score += 1; else { const s = wordSim(t, text); if (s < 0.45) return null; score += s; } }
      else if (!text.includes(t)) return null;
    }
    return { r, score };
  }).filter(Boolean) as { r: Row; score: number }[];
  scored.sort((x, y) => y.score - x.score || Number(y.r.year) - Number(x.r.year) || String(x.r.body_short).localeCompare(String(y.r.body_short)) || String(x.r.subject).localeCompare(String(y.r.subject)));
  return scored.slice(offset, offset + limit).map((x) => x.r);
}

const handlers: Record<string, (db: D1Database, a: Row) => Promise<unknown>> = {
  catalog_facets_v2: (db) => rows(db.prepare(`SELECT category_id, body_id, body, body_short, body_hi, program_id, program, program_hi, subject_id, subject, subject_hi, year, variant, COUNT(*) AS n
    FROM paper_catalog WHERE published GROUP BY 1,2,3,4,5,6,7,8,9,10,11,12,13`)),
  search_papers_v2: search,
  get_paper: (db, a) => UUID.test(String(a.p_id)) ? rows(db.prepare(`${CAT} WHERE id = ? AND published`).bind(a.p_id)) : Promise.resolve([]),
  get_paper_content: async (db, a) => { if (!UUID.test(String(a.p_id))) return null; const r = await db.prepare("SELECT content FROM papers WHERE id = ? AND published").bind(a.p_id).first<{ content: string | null }>(); return r?.content ? JSON.parse(r.content) : null; },
  related_papers: (db, a) => UUID.test(String(a.p_id)) ? rows(db.prepare(`SELECT c.* FROM paper_catalog c JOIN paper_catalog me ON me.id = ? WHERE c.subject_id = me.subject_id AND c.id <> ? AND c.published ORDER BY c.year DESC, c.variant LIMIT ?`).bind(a.p_id, a.p_id, Number(a.p_limit) || 12)) : Promise.resolve([]),
  recent_papers: (db, a) => rows(db.prepare(`${CAT} WHERE published ORDER BY created_at DESC LIMIT ?`).bind(Math.min(Number(a.p_limit) || 8, 100))),
  papers_by_ids: (db, a) => { const ids = (Array.isArray(a.p_ids) ? a.p_ids : []).filter((x) => UUID.test(String(x))).slice(0, 200); return ids.length ? rows(db.prepare(`${CAT} WHERE published AND id IN (${ids.map(() => "?").join(",")}) ORDER BY year DESC`).bind(...ids)) : Promise.resolve([]); },
  body_notes: (db, a) => UUID.test(String(a.p_body)) ? rows(db.prepare("SELECT * FROM exam_notes WHERE body_id = ? ORDER BY year DESC").bind(a.p_body)) : Promise.resolve([]),
  // plain table reads the site also does
  categories: (db) => rows(db.prepare("SELECT id, name, name_hi, sort FROM categories WHERE active ORDER BY sort")),
  stamp: async (db) => db.prepare("SELECT COUNT(*) AS n, MAX(created_at) AS newest FROM papers WHERE published").first(),
  all_ids: (db, a) => rows(db.prepare("SELECT id, created_at FROM papers WHERE published ORDER BY id LIMIT 1000 OFFSET ?").bind(Math.max(Number(a.from) || 0, 0))),
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    if (url.pathname === "/health") return json({ ok: true, papers: (await env.DB.prepare("SELECT COUNT(*) AS n FROM papers").first<{ n: number }>())?.n });
    const m = url.pathname.match(/^\/rpc\/([a-z0-9_]+)$/);
    if (!m || req.method !== "POST") return json({ error: "not found" }, 404);
    const h = handlers[m[1]]; if (!h) return json({ error: `unknown: ${m[1]}` }, 404);
    try { const args = (await req.json().catch(() => ({}))) as Row; return json(await h(env.DB, args || {})); }
    catch (e) { return json({ error: (e as Error).message }, 500); }
  },
};
