// Typed PDFs into text, on Cloudflare (toMarkdown), from the 5-minute cron. Most official papers are typed documents
// whose text is already inside the PDF: Cloudflare reads it out in about a second, free (no AI model: it takes the
// text layer as it is; a scanned page has none and comes back empty). lib/rebuild/textLayer decides what to do with it:
// a good read becomes the typed-out version; a rougher one keeps the PDF in front with the questions as text below it;
// any readable text is kept in paper_text (question search, duplicate check). Scans are left for the OCR readers
// (scripts/read-papers.ts). Every paper gets its questions in the page's text: what search engines read.
// Walks the papers by rowid (where it got to is kept in d1_meta 'cfread', with counts), so no run scans the whole
// table; after a full pass it starts again from the top at most once a day, for papers added meanwhile.
import { judgeTextLayer } from "../../../lib/rebuild/textLayer";

export interface ReadEnv { DB: D1Database; PAPERS?: R2Bucket; AI: { toMarkdown: (f: { name: string; blob: Blob }[], o?: object) => Promise<{ format: string; data?: string; error?: string }[]> } }
type State = { after: number; pass: number; read: number; retype: number; below: number; text: number; scan: number; err?: string };
const PER_RUN = 8, MAX_BYTES = 15_000_000;

export async function readPdfs(env: ReadEnv, budgetMs = 20_000) {
  if (!env.PAPERS) return;
  const row = await env.DB.prepare("SELECT v FROM d1_meta WHERE k = 'cfread'").first<{ v: string }>().catch(() => null);
  const s: State = { after: 0, pass: 0, read: 0, retype: 0, below: 0, text: 0, scan: 0, ...(row ? JSON.parse(row.v) : {}) };
  if (!s.after && s.pass && Date.now() - s.pass < 86_400_000) return; // a full pass ended less than a day ago
  const list = (await env.DB.prepare(`SELECT p.rowid AS rid, p.id, p.file_path, p.file_size FROM papers p
      WHERE p.rowid > ? AND p.published AND p.content IS NULL AND p.file_path LIKE 'r2/%'
        AND NOT EXISTS (SELECT 1 FROM paper_text t WHERE t.id = p.id) ORDER BY p.rowid LIMIT ?`)
    .bind(s.after, PER_RUN).all<{ rid: number; id: string; file_path: string; file_size: number | null }>()).results || [];
  if (!list.length) { await save(env, { ...s, after: 0, pass: Date.now() }); return; }
  const start = Date.now();
  for (const p of list) {
    if (Date.now() - start > budgetMs) break; // the rest next run
    s.after = p.rid;
    try {
      if (p.file_size && p.file_size > MAX_BYTES) continue;
      const obj = await env.PAPERS.get(p.file_path.slice(3)); if (!obj) continue;
      const out = await env.AI.toMarkdown([{ name: `${p.id}.pdf`, blob: new Blob([await obj.arrayBuffer()], { type: "application/pdf" }) }], { conversionOptions: { pdf: { metadata: false } } });
      const r = Array.isArray(out) ? out[0] : (out as unknown as { format: string; data?: string; error?: string });
      s.read++;
      const md = r?.format === "error" ? "" : (r?.data || "");
      const { use, c } = judgeTextLayer(md);
      if (!use || !c) { s.scan++; continue; } // a scan, or text that isn't readable: the OCR readers' job
      s[use]++; const q = c.quality!;
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO paper_text (id, engine, pages, chars, questions, score, text, error) VALUES (?, 'cloudflare', ?, ?, ?, ?, ?, NULL)
          ON CONFLICT(id) DO UPDATE SET engine = excluded.engine, pages = excluded.pages, chars = excluded.chars, questions = excluded.questions,
            score = excluded.score, text = excluded.text, error = NULL, at = excluded.at WHERE excluded.score > COALESCE(paper_text.score, -1)`)
          .bind(p.id, c.pages ?? null, md.length, q.questions, q.score, md.slice(0, 200_000)),
        // only if it still has no typed-out version (an upload or another reader may have done it meanwhile)
        ...(use === "text" ? [] : [env.DB.prepare("UPDATE papers SET content = ? WHERE id = ? AND content IS NULL").bind(JSON.stringify(c), p.id)]),
      ]);
    } catch (e) { s.err = `${p.id}: ${(e as Error).message}`.slice(0, 200); console.error("read pdf", s.err); }
    finally { await save(env, s); } // after each paper: a run cut short by the cron's time limit still moves on
  }
}
const save = (env: ReadEnv, s: State) =>
  env.DB.prepare("INSERT INTO d1_meta (k, v) VALUES ('cfread', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(s)).run();
