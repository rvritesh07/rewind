// Long-running crawl for GitHub Actions or your own machine (no 60-second limit).
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/crawl.ts [minutes] [part of a source's address]
import { coreClient } from "../lib/coreDb";
import { runCrawl } from "../lib/crawler/run";

if (!process.env.DATA_SYNC_KEY) { console.error("Set DATA_SYNC_KEY"); process.exit(1); }
const minutes = Number(process.argv[2] || 30);
const sb = coreClient(null); // catalogue and papers on Cloudflare D1, files on R2
// a second word reads only the sources whose address has it, now, instead of waiting for the big run's turn
async function main() {
  const only = process.argv[3]; if (!only) return console.log(JSON.stringify(await runCrawl(sb, { budgetMs: minutes * 60_000, maxItems: 100000, log: (s) => console.log(s) }), null, 2));
  const { data, error } = await sb.from("crawl_sources").select("id,name").eq("enabled", true).ilike("url", `%${only}%`); if (error) throw new Error(error.message);
  for (const s of (data || []) as { id: string; name: string }[]) { console.log(`== ${s.name}`); console.log(JSON.stringify(await runCrawl(sb, { sourceId: s.id, budgetMs: (minutes * 60_000) / data!.length, maxItems: 1000, log: (l) => console.log(l) }), null, 2)); }
}
main().catch((e) => { console.error(e); process.exit(1); });
