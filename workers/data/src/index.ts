// Rewind data service (Cloudflare Worker + D1). Each endpoint returns exactly what the matching Supabase database
// function returns, so the website can switch between the two without noticing:  POST /rpc/<name>  {args}  → JSON.
// Read-only: only SELECTs run here. Public data only (published papers on switched-on boards/courses/subjects).
import { daily } from "./daily";
import { mirror, type MirrorEnv } from "./mirror";
import { announceDue, runStmts, sweep, withTables } from "./store";
import { day, flush, sqlTag, tracked } from "./usage";
import { facets } from "./facets";
import { siteCheck } from "./sitecheck";
import { readPdfs, type ReadEnv } from "./readpdf";
import { image as aiImage } from "./image";
import { publishDue, socialRoute } from "./social";
import { answerNew, igRoute, igSubscribe } from "./igbot";
import { setNtfy } from "./ntfy";
import { answers as aiAnswers, ensure as aiTables, head as aiHead, questions as aiQuestions, readPaper as aiRead, report as aiReport, save as aiSave, solve as aiSolve, write as aiWrite, type AiEnv } from "./ai";
interface Env extends AiEnv, Omit<MirrorEnv, "DB"> { SYNC_KEY?: string; SITE_URL: string; SITE: { fetch: typeof fetch }; IG_ACCESS_TOKEN?: string; IG_BOT_TOKEN?: string; NTFY_TOPIC?: string }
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
  catalog_facets_v2: facets,
  search_papers_v2: search,
  get_paper: (db, a) => UUID.test(String(a.p_id)) ? rows(db.prepare(`${CAT} WHERE id = ? AND published`).bind(a.p_id)) : Promise.resolve([]),
  get_paper_content: async (db, a) => { if (!UUID.test(String(a.p_id))) return null; const r = await db.prepare("SELECT content FROM papers WHERE id = ? AND published").bind(a.p_id).first<{ content: string | null }>(); return r?.content ? JSON.parse(r.content) : null; },
  related_papers: (db, a) => UUID.test(String(a.p_id)) ? rows(db.prepare(`SELECT c.* FROM paper_catalog c JOIN paper_catalog me ON me.id = ? WHERE c.subject_id = me.subject_id AND c.id <> ? AND c.published ORDER BY c.year DESC, c.variant LIMIT ?`).bind(a.p_id, a.p_id, Number(a.p_limit) || 12)) : Promise.resolve([]),
  recent_papers: (db, a) => rows(db.prepare(`${CAT} WHERE published ORDER BY created_at DESC LIMIT ? OFFSET ?`).bind(Math.min(Number(a.p_limit) || 8, 100), Math.min(Math.max(Number(a.p_offset) || 0, 0), 2000))),
  papers_by_ids: (db, a) => { const ids = (Array.isArray(a.p_ids) ? a.p_ids : []).filter((x) => UUID.test(String(x))).slice(0, 200); return ids.length ? rows(db.prepare(`${CAT} WHERE published AND id IN (SELECT value FROM json_each(?)) ORDER BY year DESC`).bind(JSON.stringify(ids))) : Promise.resolve([]); },
  body_notes: (db, a) => UUID.test(String(a.p_body)) ? rows(db.prepare("SELECT * FROM exam_notes WHERE body_id = ? ORDER BY year DESC").bind(a.p_body)) : Promise.resolve([]),
  // plain table reads the site also does
  categories: (db) => rows(db.prepare("SELECT id, name, name_hi, sort FROM categories WHERE active ORDER BY sort")),
  // what the finder's cached catalog depends on: new papers, and renamed / hidden boards, courses and subjects
  stamp: async (db) => db.prepare(`SELECT (SELECT COUNT(*) FROM papers WHERE published) AS n, (SELECT MAX(created_at) FROM papers WHERE published) AS newest,
    (SELECT COALESCE(SUM(LENGTH(name) + active), 0) FROM subjects) + (SELECT COALESCE(SUM(LENGTH(name) + active), 0) FROM programs) + (SELECT COALESCE(SUM(LENGTH(name) + active), 0) FROM bodies) AS cat`).first(),
  // the page after the last id seen ("after"): OFFSET reads every skipped row again (~36k rows for the whole list, not ~7k).
  // "from" stays for a site that doesn't send "after" yet.
  all_ids: (db, a) => typeof a.after === "string" && a.after
    ? rows(db.prepare("SELECT id, created_at FROM papers WHERE published AND id > ? ORDER BY id LIMIT 1000").bind(a.after))
    : rows(db.prepare("SELECT id, created_at FROM papers WHERE published ORDER BY id LIMIT 1000 OFFSET ?").bind(Math.max(Number(a.from) || 0, 0))),
  // the site's cached paper list for search (read again only when the catalog changes): the plain papers table, no joins.
  // Paged by the last id seen, like all_ids above: with OFFSET the last page read every earlier row again, about 49k
  // rows for a 19k-paper list instead of 19k, and this is the database's single most expensive read.
  // "from" stays for a site that hasn't been deployed with "after" yet.
  paper_index: (db, a) => {
    const cols = "SELECT id, subject_id, year, variant, language, memory_based, file_path IS NOT NULL AS f, content IS NOT NULL AS c FROM papers WHERE published";
    return typeof a.after === "string" && a.after
      ? rows(db.prepare(`${cols} AND id > ? ORDER BY id LIMIT 5000`).bind(a.after))
      : rows(db.prepare(`${cols} ORDER BY id LIMIT 5000 OFFSET ?`).bind(Math.max(Number(a.from) || 0, 0)));
  },
  // words a search should also find that the catalog doesn't carry: subject codes, who conducts the exam
  subject_extra: (db) => rows(db.prepare("SELECT s.id, s.code, b.conducted_by FROM subjects s JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id WHERE s.active AND (s.code IS NOT NULL OR b.conducted_by IS NOT NULL)")),
};

// ---- Mirror: Supabase sends every insert / update / delete here (database trigger), so D1 stays an exact copy.
// Uses "insert, or update the existing row" — never "replace", which would delete and cascade to child rows.
const PK: Record<string, string[]> = { categories: ["id"], bodies: ["id"], programs: ["id"], subjects: ["id"], papers: ["id"], exam_notes: ["id"], crawl_sources: ["id"],
  crawl_items: ["id"], paper_requests: ["id"], saved_papers: ["user_id", "paper_id"], admins: ["user_id"], search_log: ["id"] };
const val = (v: unknown) => v === null || v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : typeof v === "object" ? JSON.stringify(v) : v;
// which papers' search text may have changed, as a condition on papers p / subjects s / programs g / bodies b
const AFFECTS: Record<string, string> = { papers: "p.id = ?", subjects: "s.id = ?", programs: "g.id = ?", bodies: "b.id = ?", categories: "b.category_id = ?" };
/** Keeps the search index right for rows changed through /q: before a delete only removes entries; otherwise re-adds them.
 *  The index row of a paper has the paper's own rowid, so finding it is a key lookup: the old "WHERE id IN (…)" on the
 *  index's unindexed id column read the whole index (7,000+ rows) for every paper written — millions of reads a day. */
const FTS_FROM = "FROM papers p JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id";
const ftsDel = (db: D1Database, cond: string, key: unknown) => db.prepare(`DELETE FROM paper_fts WHERE rowid IN (SELECT p.rowid ${FTS_FROM} WHERE ${cond})`).bind(key);
const ftsAdd = (db: D1Database, cond: string, key: unknown) => db.prepare(`INSERT INTO paper_fts (rowid, id, search) SELECT p.rowid, c.id, c.search FROM paper_catalog c JOIN papers p ON p.id = c.id JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id WHERE c.published AND ${cond}`).bind(key);
async function ftsTouch(db: D1Database, list: { table: string; id: string; op?: string }[]) {
  const stmts: D1PreparedStatement[] = [];
  for (const t of list.slice(0, 500)) {
    const cond = AFFECTS[t.table]; if (!cond) continue;
    stmts.push(ftsDel(db, cond, t.id));
    if (t.op !== "DELETE") stmts.push(ftsAdd(db, cond, t.id));
  }
  for (let i = 0; i < stmts.length; i += 90) await db.batch(stmts.slice(i, i + 90));
}
async function sync(db: D1Database, m: { table: string; op: string; row: Row }) {
  const pk = PK[m.table]; if (!pk || !m.row) throw new Error(`table not mirrored: ${m.table}`);
  const cols = Object.keys(m.row).filter((c) => /^[a-z_][a-z0-9_]*$/.test(c));
  const stmts: D1PreparedStatement[] = []; const cond = AFFECTS[m.table];
  if (cond) stmts.push(ftsDel(db, cond, m.row.id)); // before the row itself goes, so a deleted paper's entry is still found
  if (m.op === "DELETE") stmts.push(db.prepare(`DELETE FROM ${m.table} WHERE ${pk.map((k) => `${k} = ?`).join(" AND ")}`).bind(...pk.map((k) => val(m.row[k]))));
  else {
    const upd = cols.filter((c) => !pk.includes(c));
    stmts.push(db.prepare(`INSERT INTO ${m.table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")}) ON CONFLICT (${pk.join(",")}) DO ${upd.length ? `UPDATE SET ${upd.map((c) => `${c} = excluded.${c}`).join(", ")}` : "NOTHING"}`).bind(...cols.map((c) => val(m.row[c]))));
  }
  if (cond && m.op !== "DELETE") stmts.push(ftsAdd(db, cond, m.row.id));
  await db.batch(stmts);
}

type Ctx = { waitUntil(p: Promise<unknown>): void };
export default {
  // every request's D1 reads are counted (see usage.ts) under a label: who asked (x-from) and what for
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    setNtfy(env.NTFY_TOPIC); const url = new URL(req.url); const raw = env.DB;
    const from = (req.headers.get("x-from") || (req.headers.get("x-sync-key") ? "key" : "open")).replace(/[^a-z0-9:_-]/gi, "").slice(0, 20);
    const t = { tag: `${from}:${url.pathname.replace(/^\//, "").replace(/\//g, ":")}` };
    // Instagram's webhook (src/igbot.ts): kept here, answered by the minute timer
    if (url.pathname.startsWith("/ig/")) { t.tag = "igbot"; const r = await igRoute(req, { ...env, DB: tracked(raw, () => t.tag) }, url); if (r) { ctx.waitUntil(flush(raw)); return r; } }
    try { return await handle(req, { ...env, DB: tracked(raw, () => t.tag) } as Env, url, t); }
    finally { ctx.waitUntil(flush(raw)); }
  },
  // every 5 minutes (wrangler.toml): scheduled announcements that are due, the hourly sweep, the R2 mirror, the site check,
  // reading typed PDFs into text
  async scheduled(c: { cron?: string }, env: Env, ctx: Ctx) {
    setNtfy(env.NTFY_TOPIC); const raw = env.DB;
    // every minute: Instagram DMs and comments (src/igbot.ts). A timer, not the webhook: several messages in a row get one answer
    if (c.cron === "* * * * *") { ctx.waitUntil(answerNew({ ...env, DB: raw }).catch((e) => console.error("ig bot", (e as Error).message))); return; } env = { ...env, DB: tracked(raw, () => "cron") } as Env;
    if (env.SYNC_KEY) ctx.waitUntil(announceDue(env.DB, (p, init) => env.SITE.fetch(`${env.SITE_URL}${p}`, init), env.SYNC_KEY).catch((e) => console.error("announce due", (e as Error).message)));
    if (new Date().getUTCMinutes() < 5) ctx.waitUntil(sweep(env.DB).catch((e) => console.error("sweep", (e as Error).message)));
    // the site check, every 10 minutes (src/sitecheck.ts)
    if (env.SYNC_KEY && new Date().getUTCMinutes() % 10 < 5) ctx.waitUntil(siteCheck(raw, env.SYNC_KEY).catch((e) => console.error("site check", (e as Error).message)));
    // Rewind's own daily notification and emails, and the morning's dated email (src/daily.ts)
    if (env.SYNC_KEY) for (const morning of [false, true]) ctx.waitUntil(daily(env.DB, () => env.SITE.fetch(`${env.SITE_URL}/api/push/digest`, { method: "POST", headers: { "x-sync-key": env.SYNC_KEY!, "content-type": "application/json" }, body: JSON.stringify({ occasion: morning }) }), undefined, undefined, morning).catch((e) => console.error("daily", (e as Error).message)));
    ctx.waitUntil(mirror({ ...env, DB: raw }).catch((e) => console.error("r2 mirror", (e as Error).message)));
    // Instagram posts whose time has come (src/social.ts)
    ctx.waitUntil(publishDue({ ...env, DB: raw }).catch((e) => console.error("social", (e as Error).message)));
    // the account's subscription to Instagram's messages, once an hour (src/igbot.ts)
    if (new Date().getUTCMinutes() < 5) ctx.waitUntil(igSubscribe({ ...env, DB: raw }).catch((e) => console.error("ig subscribe", (e as Error).message)));
    // typed PDFs into text (src/readpdf.ts)
    ctx.waitUntil(readPdfs({ ...env, DB: raw } as unknown as ReadEnv).catch((e) => console.error("read pdfs", (e as Error).message)));
    ctx.waitUntil(new Promise((r) => setTimeout(r, 20_000)).then(() => flush(raw)));
  },
};

async function handle(req: Request, env: Env, url: URL, t: { tag: string }): Promise<Response> {
  {
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    // today's D1 reads so far, by label (website and crawler use it to stay under the daily limit)
    if (url.pathname === "/usage") {
      if (!env.SYNC_KEY || req.headers.get("x-sync-key") !== env.SYNC_KEY) return json({ error: "unauthorized" }, 401);
      t.tag = "usage"; const d = url.searchParams.get("day") || day();
      const list = await env.DB.prepare("SELECT tag, reads, writes, calls FROM d1_usage WHERE day = ? ORDER BY reads DESC").bind(d).all<{ tag: string; reads: number; writes: number; calls: number }>().then((r) => r.results || []).catch(() => []);
      return json({ day: d, reads: list.reduce((a, x) => a + x.reads, 0), writes: list.reduce((a, x) => a + x.writes, 0), top: list.slice(0, 40) });
    }
    { const s = await socialRoute(req, env, url); if (s) { t.tag = "social"; return s; } }
    if (url.pathname === "/health") return json({ ok: true, papers: (await env.DB.prepare("SELECT COUNT(*) AS n FROM papers").first<{ n: number }>())?.n });
    if (url.pathname === "/sync" && req.method === "POST") {
      if (!env.SYNC_KEY || req.headers.get("x-sync-key") !== env.SYNC_KEY) return json({ error: "unauthorized" }, 401);
      try { await sync(env.DB, (await req.json()) as { table: string; op: string; row: Row }); return json({ ok: true }); }
      catch (e) { console.error("sync failed", (e as Error).message); return json({ error: (e as Error).message }, 500); }
    }
    // the website's own D1 tables (notifications, announcements…): parameterised SQL, website only
    if (url.pathname === "/q" && req.method === "POST") {
      if (!env.SYNC_KEY || req.headers.get("x-sync-key") !== env.SYNC_KEY) return json({ error: "unauthorized" }, 401);
      try {
        const b = (await req.json()) as { stmts: { sql: string; params?: unknown[] }[]; touch?: { table: string; id: string; op?: string }[] };
        t.tag = `${t.tag.split(":")[0]}:${b.stmts?.length === 1 && b.stmts[0].sql === "SELECT 1" && b.touch?.length ? `index ${b.touch[0].table}` : sqlTag(b.stmts?.[0]?.sql)}`;
        const before = (b.touch || []).filter((t) => t.op === "DELETE"), after = (b.touch || []).filter((t) => t.op !== "DELETE");
        if (before.length) await ftsTouch(env.DB, before);
        const results = await runStmts(env.DB, b.stmts);
        if (after.length) await ftsTouch(env.DB, after);
        return json({ results });
      }
      catch (e) { console.error("q failed", (e as Error).message); return json({ error: (e as Error).message }, 500); }
    }
    // "Solve with AI" — only the website calls these (same key as the mirror)
    const ai = url.pathname.match(/^\/ai\/(questions|answers|solve|save|report|head|read|write|image)$/);
    if (ai && req.method === "POST") {
      if (!env.SYNC_KEY || req.headers.get("x-sync-key") !== env.SYNC_KEY) return json({ error: "unauthorized" }, 401);
      try {
        const a = (await req.json()) as Row & { paper_id: string };
        if (ai[1] === "head") return json(await aiHead(env, a as never));
        if (ai[1] === "read") return json(await aiRead(env, a as never));
        if (ai[1] === "write") return json(await aiWrite(env, a as never));
        if (ai[1] === "image") return json(await aiImage(env, a as never));
        if (!UUID.test(String(a.paper_id))) return json({ error: "bad paper" }, 400);
        // the AI tables are made only if missing (see withTables)
        const run = () => ai[1] === "answers" ? aiAnswers(env, a as never) : ai[1] === "questions" ? aiQuestions(env, a as never) : ai[1] === "solve" ? aiSolve(env, a as never) : ai[1] === "save" ? aiSave(env, a as never) : aiReport(env, a as never);
        return json(await withTables<unknown>(run, () => aiTables(env.DB)));
      } catch (e) { console.error("ai failed", (e as Error).message); return json({ error: (e as Error).message }, 502); }
    }
    const m = url.pathname.match(/^\/rpc\/([a-z0-9_]+)$/);
    if (!m || req.method !== "POST") return json({ error: "not found" }, 404);
    const h = handlers[m[1]]; if (!h) return json({ error: `unknown: ${m[1]}` }, 404);
    try { const args = (await req.json().catch(() => ({}))) as Row; return json(await h(env.DB, args || {})); }
    catch (e) { return json({ error: (e as Error).message }, 500); }
  }
}
