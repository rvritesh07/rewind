// Try-out of reading unread papers' own text (what workers/data/src/readpdf.ts does with Cloudflare's toMarkdown),
// with poppler's pdftotext standing in for Cloudflare (both take the PDF's text layer as it is): how many papers have
// text inside, and how the rules reader scores them. Report only; nothing is written.
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/cfread-test.ts [n]
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { d1All } from "../lib/d1";
import { judgeTextLayer } from "../lib/rebuild/textLayer";
import { readFile } from "./siteFiles";

async function main() {
  const n = Number(process.argv[2]) || 20;
  const rows = await d1All<{ id: string; file_path: string; title: string }>(`SELECT p.id, p.file_path, s.name || ' ' || p.year AS title FROM papers p JOIN subjects s ON s.id = p.subject_id
    WHERE p.published AND p.content IS NULL AND p.file_path LIKE 'r2/%' AND NOT EXISTS (SELECT 1 FROM paper_text t WHERE t.id = p.id)
    ORDER BY random() LIMIT ?`, [n]);
  const n2 = { retype: 0, below: 0, text: 0, none: 0 };
  for (const r of rows) {
    try {
      writeFileSync("/tmp/p.pdf", await readFile(null, r.file_path));
      // pages as Marker's page breaks, so the reader counts them
      const md = execFileSync("pdftotext", ["-enc", "UTF-8", "/tmp/p.pdf", "-"], { maxBuffer: 50e6 }).toString().split("\f").map((pg, i) => `{${i}}${"-".repeat(48)}\n${pg}`).join("\n");
      const { use, c } = judgeTextLayer(md); n2[use || "none"]++;
      const q = c?.quality;
      console.log(`${use || "none"} · ${r.title}${q ? ` · score ${q.score} · ${q.questions} q` : ""}`);
      if (use === "below" && c) console.log("   e.g. " + c.sections.flatMap((x) => x.questions).slice(0, 2).map((x) => `Q${x.n}. ${x.text.slice(0, 140)}`).join(" | "));
    } catch (e) { console.log(r.id, "error", (e as Error).message); }
  }
  console.log(`\n${rows.length} papers: ${n2.retype} typed out, ${n2.below} PDF + questions as text, ${n2.text} text only, ${n2.none} scans or unreadable`);
}
main().catch((e) => { console.error(e); process.exit(1); });
