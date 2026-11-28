// Long-running crawl for GitHub Actions or your own machine (no 60-second limit).
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/crawl.ts [minutes]
import { coreClient } from "../lib/coreDb";
import { runCrawl } from "../lib/crawler/run";

if (!process.env.DATA_SYNC_KEY) { console.error("Set DATA_SYNC_KEY"); process.exit(1); }
const minutes = Number(process.argv[2] || 30);
const sb = coreClient(null); // catalogue and papers on Cloudflare D1, files on R2
runCrawl(sb, { budgetMs: minutes * 60_000, maxItems: 100000, log: (s) => console.log(s) })
  .then((r) => { console.log(JSON.stringify(r, null, 2)); })
  .catch((e) => { console.error(e); process.exit(1); });
