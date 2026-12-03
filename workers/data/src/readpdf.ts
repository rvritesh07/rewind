// Typed PDFs into text, on Cloudflare (toMarkdown), from the 5-minute cron. Most official papers are typed documents
// whose text is already inside the PDF: Cloudflare reads it out in a moment, free (no AI model: it takes the text layer
// as it is; a scanned page has none and comes back empty). The text goes through the same rules reader as uploads and
// the GitHub readers (lib/rebuild): a paper that reads well (score ≥ 70, 3+ questions, not garbled) gets its typed-out
// version, so its page carries the questions as text for search engines and screen readers. Scans and weak reads are
// left for the GitHub readers (scripts/read-papers.ts, which OCR), so nothing is written for them here.
// Walks the papers by rowid (where it got to is kept in d1_meta 'cfread'), so no run scans the whole table; after a
// full pass it starts again from the top at most once a day, for papers added meanwhile.
import { mdLines } from "../../../lib/rebuild/markdown";
import { parsePaper } from "../../../lib/rebuild/parse";

export interface ReadEnv { DB: D1Database; PAPERS?: R2Bucket; AI: { toMarkdown: (f: { name: string; blob: Blob }[], o?: object) => Promise<{ format: string; data?: string; error?: string }[]> } }
type State = { after: number; pass: number; read: number; typed: number };
const PER_RUN = 12, GOOD = 70, MAX_BYTES = 15_000_000;

export async function readPdfs(env: ReadEnv, budgetMs = 40_000) {
  if (!env.PAPERS) return;
  const row = await env.DB.prepare("SELECT v FROM d1_meta WHERE k = 'cfread'").first<{ v: string }>().catch(() => null);
  const s: State = row ? JSON.parse(row.v) : { after: 0, pass: 0, read: 0, typed: 0 };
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
    if (p.file_size && p.file_size > MAX_BYTES) continue;
    try {
      const obj = await env.PAPERS.get(p.file_path.slice(3)); if (!obj) continue;
      const [r] = await env.AI.toMarkdown([{ name: `${p.id}.pdf`, blob: new Blob([await obj.arrayBuffer()], { type: "application/pdf" }) }], { conversionOptions: { pdf: { metadata: false } } });
      s.read++;
      const md = r?.format === "error" ? "" : (r?.data || "");
      if (md.replace(/\s+/g, "").length < 300) continue; // a scan (no text inside): the OCR readers' job
      const { lines, pages } = mdLines(cfMarkdown(md, p.id)); const c = parsePaper(lines, pages); c.by = "rules"; c.reader = "cloudflare";
      const q = c.quality!;
      if (!(q.score >= GOOD && q.questions >= 3 && !q.garbled)) continue; // weak: the GitHub readers may do better
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO paper_text (id, engine, pages, chars, questions, score, text, error) VALUES (?, 'cloudflare', ?, ?, ?, ?, ?, NULL)
          ON CONFLICT(id) DO UPDATE SET engine = excluded.engine, pages = excluded.pages, chars = excluded.chars, questions = excluded.questions,
            score = excluded.score, text = excluded.text, error = NULL, at = excluded.at WHERE excluded.score > COALESCE(paper_text.score, -1)`)
          .bind(p.id, c.pages ?? null, md.length, q.questions, q.score, md.slice(0, 200_000)),
        // only if it still has no typed-out version (an upload or another reader may have done it meanwhile)
        env.DB.prepare("UPDATE papers SET content = ? WHERE id = ? AND content IS NULL").bind(JSON.stringify(c), p.id),
      ]);
      s.typed++;
    } catch (e) { console.error("read pdf", p.id, (e as Error).message); }
  }
  await save(env, s);
}
/** Cloudflare's PDF markdown as the readers' markdown: its "Page N" headings become page breaks; its own wrapper
 *  headings (the file name, "Contents", "Metadata") aren't the paper's text. */
export const cfMarkdown = (md: string, id: string) => md.split("\n").map((l) => {
  const pg = l.match(/^#{1,6}\s*Page\s+(\d+)\s*$/i); if (pg) return `{${Number(pg[1]) - 1}}${"-".repeat(48)}`;
  return /^#{1,6}\s*(Contents|Metadata)\s*$/i.test(l) || l.trim() === `# ${id}.pdf` ? "" : l;
}).join("\n");
const save = (env: ReadEnv, s: State) =>
  env.DB.prepare("INSERT INTO d1_meta (k, v) VALUES ('cfread', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(s)).run();
