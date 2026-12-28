// One-time: picks UP Board papers without a typed version for Rewind's reader (scripts/read-papers.ts save).
//   list <dir> <shard> <shards> <limit>   ·   try <outDir> <dir>  (scores only, saves nothing)
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { d1All } from "../lib/d1";
import { mdLines } from "../lib/rebuild/markdown";
import { parsePaper } from "../lib/rebuild/parse";
const [cmd, a, b, c, d] = process.argv.slice(2);
async function main() {
  if (cmd === "list") {
    const rows = await d1All<{ id: string; file_path: string; source_url: string }>(`SELECT p.id, p.file_path, p.source_url FROM papers p LEFT JOIN paper_text t ON t.id = p.id
      WHERE p.source_id IN (SELECT id FROM crawl_sources WHERE url LIKE 'https://www.upboardonline.com/%') AND p.content IS NULL AND t.id IS NULL ORDER BY p.year DESC, p.id`);
    const mine = rows.filter((_, i) => i % Number(c) === Number(b)).slice(0, Number(d));
    mkdirSync(`${a}/in`, { recursive: true });
    for (const r of mine) copyFileSync(`files/pdf/${r.source_url.split("/").pop()}`, `${a}/in/${r.id}.pdf`);
    writeFileSync(`${a}/list.json`, JSON.stringify(mine)); console.log(`${mine.length} of ${rows.length}`);
  } else for (const r of JSON.parse(readFileSync(`${b}/list.json`, "utf8"))) {
    const f = [`${a}/${r.id}/${r.id}.md`, `${a}/${r.id}.md`].find(existsSync); if (!f) { console.log("not read", r.source_url); continue; }
    const md = readFileSync(f, "utf8"); const { lines, pages } = mdLines(md); const p = parsePaper(lines, pages);
    console.log(`#### ${r.id} ${r.source_url.split("/").pop()} score ${p.quality?.score} questions ${p.quality?.questions} garbled ${p.quality?.garbled} notes ${p.quality?.notes?.join("; ")}`);
    writeFileSync(`${a}/${r.id}.json`, JSON.stringify(p, null, 1)); writeFileSync(`${a}/${r.id}.md.txt`, md);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
