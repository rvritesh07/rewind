// One-time: files the checked UP Board scans in ../files/pdf through the app's own filing code (lib/crawler/run fileOne).
import { readdirSync, readFileSync } from "node:fs";
import { coreClient } from "../lib/coreDb";
import { d1Run } from "../lib/d1";
import { extractLinks } from "../lib/crawler/extract";
import { fileOne, loadCatalog, type Item, type RunSummary } from "../lib/crawler/run";
import type { Source } from "../lib/crawler/types";
const DIR = "files/pdf/", LIMIT = Number(process.argv[2] || 5000);
const sb = coreClient(null);
async function main() {
  const { data, error } = await sb.from("crawl_sources").select("*").like("url", "https://www.upboardonline.com/%"); if (error) throw new Error(error.message);
  const sum: RunSummary = { discovered: 0, published: 0, review: 0, skipped: 0, errors: 0, remaining: 0, notes: [] };
  for (const s of data as unknown as Source[]) {
    const { programs, subjects } = await loadCatalog(sb, [s.body_id]);
    const n = /class-(1[02])/.exec(s.link_pattern)![1];
    const names = readdirSync(DIR).filter((f) => f.includes(`class-${n}-`)).map((f) => f.replace(".pdf", "")).reverse();
    const { links } = extractLinks(`<body>${names.map((x) => `<a href="/papers/${x}.html">${x.toUpperCase()}</a>`).join("")}</body>`, s.url, s);
    console.log(`${s.name}: ${names.length} files, ${links.length} accepted by its rules`);
    const queue = links.slice(0, LIMIT);
    const worker = async () => {
      for (let l = queue.shift(); l; l = queue.shift()) try {
        await sb.from("crawl_items").upsert({ source_id: s.id, url: l.url, entry: "", link_text: l.link_text, row_text: l.row_text, heading: l.heading }, { onConflict: "url,entry", ignoreDuplicates: true });
        const { data: it, error: e } = await sb.from("crawl_items").select("id,source_id,url,entry,link_text,row_text,heading,reason,status").eq("url", l.url).eq("entry", "").single(); if (e) throw new Error(e.message);
        if ((it as unknown as { status: string }).status !== "new") continue; // a second run carries on where the first stopped
        await fileOne(sb, it as unknown as Item, l, s, programs, subjects, "UP Board", new Uint8Array(readFileSync(DIR + l.url.split("/").pop())), false, sum, (m) => console.log(m));
      } catch (e) { sum.errors++; console.log(`ERROR ${l.url}: ${(e as Error).message}`); }
    };
    await worker1(worker);
  }
  console.log(JSON.stringify(sum));
  if (sum.published) await d1Run("INSERT INTO d1_meta (k, v) VALUES ('release', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", [String(Date.now())]);
}
const worker1 = (w: () => Promise<void>) => Promise.all([w(), w(), w(), w()]);
main().catch((e) => { console.error(e); process.exit(1); });
