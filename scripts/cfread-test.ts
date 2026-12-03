// Try-out of reading unread papers' own text (what workers/data/src/readpdf.ts does with Cloudflare's toMarkdown),
// with poppler's pdftotext standing in for Cloudflare (both take the PDF's text layer as it is): how many papers have
// text inside, and how the rules reader scores them. Report only; nothing is written.
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/cfread-test.ts [n]
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { d1All } from "../lib/d1";
import { mdLines } from "../lib/rebuild/markdown";
import { parsePaper } from "../lib/rebuild/parse";
import { readFile } from "./siteFiles";

async function main() {
  const n = Number(process.argv[2]) || 20;
  const rows = await d1All<{ id: string; file_path: string; title: string }>(`SELECT p.id, p.file_path, s.name || ' ' || p.year AS title FROM papers p JOIN subjects s ON s.id = p.subject_id
    WHERE p.published AND p.content IS NULL AND p.file_path LIKE 'r2/%' AND NOT EXISTS (SELECT 1 FROM paper_text t WHERE t.id = p.id)
    ORDER BY random() LIMIT ?`, [n]);
  let text = 0, good = 0, shown = 0;
  for (const r of rows) {
    const t0 = Date.now();
    try {
      writeFileSync("/tmp/p.pdf", await readFile(null, r.file_path));
      // pages as Marker's page breaks, so the reader counts them
      const md = execFileSync("pdftotext", ["-enc", "UTF-8", "/tmp/p.pdf", "-"], { maxBuffer: 50e6 }).toString().split("\f").map((pg, i) => `{${i}}${"-".repeat(48)}\n${pg}`).join("\n");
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
