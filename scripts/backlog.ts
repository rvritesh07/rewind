// How big the paper backlog is and how fast it moves (report only, changes nothing): the admin Inbox by status, PDFs
// not yet read into text (and how far the Cloudflare reader has got), and what the AI reviewer decided per day this week. Run by .github/workflows/backlog.yml,
// which adds Cloudflare's own count of Workers AI use (neurons) for the cost per paper (and per day).
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/backlog.ts
import { d1All } from "../lib/d1";

async function main() {
  const q = async (label: string, sql: string) => { try { console.log(label, JSON.stringify(await d1All(sql))); } catch (e) { console.log(label, "error", (e as Error).message); } };
  await q("inbox by status:", "SELECT status, COUNT(*) n FROM crawl_items GROUP BY status ORDER BY n DESC");
  await q("inbox waiting, by why (top 12):", "SELECT substr(reason, 1, 60) why, COUNT(*) n FROM crawl_items WHERE status = 'review' GROUP BY why ORDER BY n DESC LIMIT 12");
  await q("published papers:", "SELECT COUNT(*) n, SUM(content IS NOT NULL) typed, SUM(file_path LIKE 'r2/%') pdf FROM papers WHERE published");
  await q("PDFs not read into text yet:", "SELECT COUNT(*) n FROM papers p WHERE p.published AND p.content IS NULL AND p.file_path LIKE 'r2/%' AND NOT EXISTS (SELECT 1 FROM paper_text t WHERE t.id = p.id)");
  await q("Cloudflare PDF reading so far (workers/data/src/readpdf.ts):", "SELECT v FROM d1_meta WHERE k = 'cfread'");
  await q("Why the AI reviewer left papers for a person (2 days):", "SELECT substr(reason, 1, 90) why, COUNT(*) n FROM crawl_items WHERE reason LIKE 'AI checked%' AND updated_at >= datetime('now', '-2 days') GROUP BY why ORDER BY n DESC LIMIT 15");
  await q("Paper requests, last 2 days:", "SELECT substr(r.id, 1, 8) id, r.created_at, r.status, r.reason, r.user_id IS NOT NULL AS signed_in, u.email_confirmed_at IS NOT NULL AS verified, (SELECT 1 FROM mail_optout o WHERE o.email = lower(u.email)) AS opted_out, substr(r.subject, 1, 30) subject FROM paper_requests r LEFT JOIN users u ON u.id = r.user_id WHERE r.created_at >= datetime('now', '-2 days') ORDER BY r.created_at DESC LIMIT 20");
  await q("AI reviewer decisions per day (7 days):", "SELECT substr(updated_at, 1, 10) day, status, COUNT(*) n FROM crawl_items WHERE reason LIKE 'AI%' AND updated_at >= datetime('now', '-7 days') GROUP BY day, status ORDER BY day");
  await q("crawler finds per day (7 days):", "SELECT substr(created_at, 1, 10) day, COUNT(*) n FROM crawl_items WHERE created_at >= datetime('now', '-7 days') GROUP BY day ORDER BY day");
  await q("papers published per day (7 days):", "SELECT substr(created_at, 1, 10) day, COUNT(*) n FROM papers WHERE published AND created_at >= datetime('now', '-7 days') GROUP BY day ORDER BY day");
}
main().catch((e) => { console.error(e); process.exit(1); });
