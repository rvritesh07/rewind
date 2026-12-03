// Try-out of Cloudflare's PDF → text (workers/data/src/readpdf.ts) on a sample of unread papers, through the REST API:
// how many come back with text, and how the rules reader scores them. Report only; nothing is written.
//   DATA_SYNC_KEY=… CLOUDFLARE_API_TOKEN=… ACC=… node --conditions=react-server --import tsx scripts/cfread-test.ts [n]
import { d1All } from "../lib/d1";
import { mdLines } from "../lib/rebuild/markdown";
import { parsePaper } from "../lib/rebuild/parse";
import { readFile } from "./siteFiles";

async function main() {
  const n = Number(process.argv[2]) || 20;
  const rows = await d1All<{ id: string; file_path: string; title: string }>(`SELECT p.id, p.file_path, s.name || ' ' || p.year AS title FROM papers p JOIN subjects s ON s.id = p.subject_id
    WHERE p.published AND p.content IS NULL AND p.file_path LIKE 'r2/%' AND NOT EXISTS (SELECT 1 FROM paper_text t WHERE t.id = p.id)
    ORDER BY p.rowid DESC LIMIT ?`, [n]);
  let text = 0, good = 0, shown = 0;
  for (const r of rows) {
    const t0 = Date.now();
    try {
      const fd = new FormData(); fd.append("files", new Blob([Buffer.from(await readFile(null, r.file_path))], { type: "application/pdf" }), `${r.id}.pdf`);
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.ACC}/ai/tomarkdown`, { method: "POST", headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` }, body: fd });
      const j = (await res.json()) as { success?: boolean; result?: { format: string; data?: string; error?: string }[]; errors?: unknown };
      if (!j.success) { console.log(r.id, "API", res.status, JSON.stringify(j.errors).slice(0, 300)); continue; }
      const md = j.result?.[0]?.data || "";
      const chars = md.replace(/\s+/g, "").length;
      const { lines, pages } = mdLines(md); const c = parsePaper(lines, pages); const q = c.quality!;
      const ok = chars >= 300 && q.score >= 70 && q.questions >= 3 && !q.garbled;
      if (chars >= 300) text++; if (ok) good++;
      console.log(`${ok ? "GOOD" : chars >= 300 ? "weak" : "scan"} ${r.title} · ${chars} chars · ${pages} pages · score ${q.score} · ${q.questions} q · garbled ${q.garbled} · ${Date.now() - t0} ms`);
      if (chars >= 300 && shown < 2) { shown++; console.log("---- start of markdown ----\n" + md.slice(0, 900) + "\n---- end ----"); }
    } catch (e) { console.log(r.id, "error", (e as Error).message); }
  }
  console.log(`\n${rows.length} papers: ${text} have text inside, ${good} read well enough to type out`);
}
main().catch((e) => { console.error(e); process.exit(1); });
