// Dry run of crawler sources (reads pages, writes no papers): the result goes into each source's status line as
// "Test: …", so it can be checked from anywhere. Which sources: those whose status starts with "Try" (new ones), or
// the ids given.   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/try-sources.ts [id…]
import { coreClient } from "../lib/coreDb";
import { testSource } from "../lib/crawler/run";
import type { Source } from "../lib/crawler/types";

const sb = coreClient(null);
async function main() {
  const ids = process.argv.slice(2);
  let q = sb.from("crawl_sources").select("*");
  q = ids.length ? q.in("id", ids) : q.like("last_status", "Try%");
  const { data, error } = await q; if (error) throw new Error(error.message);
  const list = (data || []) as Source[]; console.log(`${list.length} source(s) to try`);
  for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map(async (s) => {
    let status: string;
    try {
      const r = await testSource(sb, s, { budgetMs: 90_000, download: true });
      const years = [...new Set(r.links.map((l) => l.year).filter(Boolean))].sort().join(",");
      const eg = r.links.slice(0, 3).map((l) => `${(l.link_text || l.url.split("/").pop() || "").slice(0, 50)} [${l.year ?? "?"}|${l.subject ?? "-"}]`).join(" ; ");
      status = `Test: ${r.links.length} paper link(s), ${r.pages.length} page(s); years ${years || "-"}; e.g. ${eg || "-"}; ${r.download || ""} ${r.note || ""}`;
    } catch (e) { status = `Test failed: ${(e as Error).message}`; }
    status = status.replace(/\s+/g, " ").slice(0, 900);
    await sb.from("crawl_sources").update({ last_status: status }).eq("id", s.id);
    console.log(`${s.name}: ${status}`);
  }));
}
main().catch((e) => { console.error(e); process.exit(1); });
