// One-time: files the checked, cleaned Bihar Board scans in files/pdf through the app's own filing code (lib/crawler/run fileOne).
import { existsSync, readFileSync } from "node:fs";
import { coreClient } from "../lib/coreDb";
import { d1Run } from "../lib/d1";
import { fileOne, loadCatalog, type Item, type RunSummary } from "../lib/crawler/run";
import type { Source } from "../lib/crawler/types";
import { BIHAR, BIHAR_CLASSES } from "./biharBoard";
const N = Number(process.argv[2] || 0); // N = only the first N of each class (a trial)
const sb = coreClient(null), file = (u: string) => `files/pdf/${u.split("/").pop()}`;
async function main() {
  const { data, error } = await sb.from("crawl_sources").select("*").eq("url", "https://www.bsebstudy.com/").single(); if (error) throw new Error(error.message);
  const s = data as unknown as Source, sum: RunSummary = { discovered: 0, published: 0, review: 0, skipped: 0, errors: 0, remaining: 0, notes: [] };
  const { programs, subjects } = await loadCatalog(sb, [s.body_id]);
  const queue = N ? BIHAR_CLASSES.flatMap((c) => BIHAR.filter(([, n]) => n.startsWith(`${c} |`)).slice(0, N)) : [...BIHAR];
  console.log(`${queue.length} papers, ${queue.filter(([u]) => !existsSync(file(u))).length} files missing`);
  const worker = async () => {
    for (let q = queue.shift(); q; q = queue.shift()) try {
      const l = { url: q[0], link_text: q[1], row_text: "", heading: "" };
      await sb.from("crawl_items").upsert({ source_id: s.id, entry: "", ...l }, { onConflict: "url,entry", ignoreDuplicates: true });
      const { data: it, error: e } = await sb.from("crawl_items").select("id,source_id,url,entry,link_text,row_text,heading,reason,status").eq("url", l.url).eq("entry", "").single(); if (e) throw new Error(e.message);
      if ((it as unknown as { status: string }).status !== "new") continue; // a second run carries on where the first stopped
      await fileOne(sb, it as unknown as Item, l, s, programs, subjects, "Bihar Board", new Uint8Array(readFileSync(file(l.url))), false, sum, (m) => console.log(m));
    } catch (e) { sum.errors++; console.log(`ERROR ${q[0]}: ${(e as Error).message}`); }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  console.log(JSON.stringify(sum));
  if (sum.published) await d1Run("INSERT INTO d1_meta (k, v) VALUES ('release', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", [String(Date.now())]);
}
main().catch((e) => { console.error(e); process.exit(1); });
