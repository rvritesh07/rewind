// Long-running crawl for GitHub Actions or your own machine (no 60-second limit).
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/crawl.ts [minutes] [part of a source's address]
import { coreClient } from "../lib/coreDb";
import { runCrawl } from "../lib/crawler/run";
import { d1Run } from "../lib/d1";

if (!process.env.DATA_SYNC_KEY) { console.error("Set DATA_SYNC_KEY"); process.exit(1); }
const minutes = Number(process.argv[2] || 30);
const sb = coreClient(null); // catalogue and papers on Cloudflare D1, files on R2
// papers went live: the site's lists read the catalog again within minutes (lib/data released), not at the next 6-hour check
const release = () => d1Run("INSERT INTO d1_meta (k, v) VALUES ('release', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", [String(Date.now())]);
// a second word reads only the sources whose address has it, now, instead of waiting for the big run's turn
async function main() {
  const only = process.argv[3];
  if (!only) { const r = await runCrawl(sb, { budgetMs: minutes * 60_000, maxItems: 100000, log: (s) => console.log(s) }); console.log(JSON.stringify(r, null, 2)); if (r.published) await release(); return; }
  const { data, error } = await sb.from("crawl_sources").select("id,name").eq("enabled", true).ilike("url", `%${only}%`); if (error) throw new Error(error.message);
  const end = Date.now() + minutes * 60_000; let live = 0;
  for (const [i, s] of ((data || []) as { id: string; name: string }[]).entries()) {
    console.log(`== ${s.name}`); const till = Date.now() + (end - Date.now()) / (data!.length - i);
    // papers cut out of a combined file join the queue behind the reader, so the queue is read again until nothing moves
    for (let again = false; till - Date.now() > 60_000; again = true) {
      const r = await runCrawl(sb, { sourceId: s.id, budgetMs: till - Date.now(), maxItems: 20_000, discover: !again, log: (l) => console.log(l) });
      live += r.published; console.log(JSON.stringify(r, null, 2)); if (!r.remaining || !(r.published + r.review)) break;
    }
  }
  if (live) await release();
}
main().catch((e) => { console.error(e); process.exit(1); });
