// Long-running crawl for GitHub Actions or your own machine (no 60-second limit).
//   NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node --conditions=react-server --import tsx scripts/crawl.ts [minutes]
import { createClient } from "@supabase/supabase-js";
import { coreClient } from "../lib/coreDb";
import { runCrawl } from "../lib/crawler/run";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }
const minutes = Number(process.argv[2] || 30);
// catalogue and paper tables are on Cloudflare D1 now (lib/coreDb); files, sign-in and the rest still via Supabase
const sb = coreClient(null, createClient(url, key, { auth: { persistSession: false } }));
runCrawl(sb, { budgetMs: minutes * 60_000, maxItems: 100000, log: (s) => console.log(s) })
  .then((r) => { console.log(JSON.stringify(r, null, 2)); })
  .catch((e) => { console.error(e); process.exit(1); });
