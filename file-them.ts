// One-time: the papers whose file was replaced get a new address (phones keep opened papers by address).
import { readFileSync } from "node:fs";
import { coreClient } from "../lib/coreDb";
import { d1All, d1Run } from "../lib/d1";
import { savePaperFile } from "../lib/paperFiles";
async function main() {
  const sb = coreClient(null), clean = new Set(readFileSync("files/cleaned.txt", "utf8").split("\n").filter(Boolean)); let n = 0, bad = 0;
  const rows = await d1All<{ id: string; file_path: string; source_url: string }>("SELECT id, file_path, source_url FROM papers WHERE created_at < '2026-12-28T11:30' AND source_id IN (SELECT id FROM crawl_sources WHERE url LIKE 'https://www.upboardonline.com/%') AND file_path NOT LIKE '%-c.pdf'");
  for (const r of rows) {
    const f = r.source_url.split("/").pop()!; if (!clean.has(f.replace(".pdf", ""))) continue;
    try { const b = new Uint8Array(readFileSync(`files/pdf/${f}`)); const p = await savePaperFile(sb, r.file_path.replace(/^r2\//, "").replace(/\.pdf$/, "-c.pdf"), b); await d1Run("UPDATE papers SET file_path = ?, file_size = ? WHERE id = ?", [p, b.length, r.id]); n++; console.log(`OLD ${r.file_path}`); }
    catch (e) { bad++; console.log(`FAILED ${f}: ${(e as Error).message}`); }
  }
  await d1Run("INSERT INTO d1_meta (k, v) VALUES ('release', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", [String(Date.now())]);
  console.log(`new address: ${n}, failed: ${bad}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
