// Read only: every source for JAC or from jharkhandstudy.com, and what it found but hasn't published.
import { d1All } from "../lib/d1";
async function main() {
  const src = await d1All<any>("SELECT id,name,url,enabled,mode,auto_publish,min_year,ignore_robots,(permission_note IS NOT NULL AND permission_note<>'') AS has_note,link_pattern,follow_pattern,exclude_pattern,max_pages,last_status,last_run_at FROM crawl_sources WHERE body_id=? OR url LIKE '%jharkhandstudy%'", ["f744777d-df51-48a9-b787-2eca0bb3172f"]);
  for (const s of src) {
    const n = await d1All<any>("SELECT status, COUNT(*) n FROM crawl_items WHERE source_id=? GROUP BY status", [s.id]);
    console.log(JSON.stringify(s)); console.log("  COUNTS", n.map((r) => `${r.status}:${r.n}`).join(" "));
    for (const r of await d1All<any>("SELECT status,reason,link_text,url FROM crawl_items WHERE source_id=? AND status IN ('new','queued','review','error','split','skipped') ORDER BY status LIMIT 150", [s.id])) console.log("  -", r.status, "|", (r.reason || "").slice(0, 90), "|", (r.link_text || "").slice(0, 70), "|", r.url);
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
