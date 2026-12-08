// The source finder: for universities in the catalogue that have a website but no crawler source yet, opens the home
// page, follows the links named as question papers ("Previous Year Question Papers", "Question Bank"…) one or two steps,
// and saves the page with the most paper PDFs as a crawler source. Same rules as every source: robots.txt is respected
// (lib/crawler/fetcher), only the university's own site is read, nothing is published by this file. The crawler then
// files what it finds into the Inbox (auto_publish off) and the AI reviewer publishes only real question papers without
// answers. Works through the universities in id order; where it got to is kept in d1_meta 'findsrc'.
// With "colleges": the same for affiliated colleges (data/colleges.csv), filing their papers under their university —
// many universities never publish their papers, while their colleges do.
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/find-sources.ts [colleges] [how many] [--dry]
import { coreClient } from "../lib/coreDb";
import { d1All, d1JobStop, d1One, d1Run } from "../lib/d1";
import { getText } from "../lib/crawler/fetcher";
import { readFileSync } from "node:fs";
import { COLLEGE_EXCLUDE, EXCLUDE, hubPages, nameKey, paperPages, paperPdfs, parseCsvLine } from "../lib/crawler/findSource";

const args = process.argv.slice(2);
const DRY = args.includes("--dry");
const COLLEGES = args.includes("colleges");
const MAX = Number(args.find((a) => /^\d+$/.test(a)) || 150);
const MIN_PDFS = 10, ENABLE_AT = 15, PAGES = 14;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Body = { id: string; name: string; short_name: string | null; website: string };
type Found = { url: string; n: number; follow?: string[] };

/** The best paper page of one university, or why there is none. */
export async function search(b: { website: string }, exclude?: string): Promise<Found | string> {
  const home = /^https?:\/\//i.test(b.website) ? b.website.trim() : `https://${b.website.trim()}`;
  let html: string;
  try { html = await getText(home); } catch (e) { return `home page: ${(e as Error).message.slice(0, 120)}`; }
  // PDFs the home page already links (a site-wide menu: committee lists, UGC schemes…) are not a paper page's papers
  const menu = new Set(paperPdfs(html, home, exclude));
  const count = (h: string, url: string) => paperPdfs(h, url, exclude).filter((u) => !menu.has(u)).length;
  const seen = new Set<string>([home]); let best: Found = { url: "", n: 0 }; let opened = 0;
  let pages = paperPages(html, home, home);
  if (!pages.length) for (const hub of hubPages(html, home, home)) { // not on the home page: one step into its exam / student pages
    if (opened >= 4) break; seen.add(hub); opened++;
    try { pages.push(...paperPages(await getText(hub), hub, home).filter((p) => !pages.includes(p))); } catch { /* skip */ }
  }
  pages = pages.slice(0, 8);
  for (const page of pages) {
    if (opened >= PAGES) break;
    if (seen.has(page)) continue; seen.add(page); opened++;
    let h: string; try { h = await getText(page); } catch { continue; }
    const own = count(h, page); if (own > best.n) best = { url: page, n: own };
    // a page that only lists years or courses: its own paper pages, together, may beat any single one
    const kids: { url: string; n: number }[] = [];
    for (const kid of paperPages(h, page, home)) {
      if (opened >= PAGES) break;
      if (seen.has(kid)) continue; seen.add(kid); opened++;
      try { const n = count(await getText(kid), kid); if (n >= 3) kids.push({ url: kid, n }); if (n > best.n) best = { url: kid, n }; } catch { /* skip */ }
    }
    const sum = own + kids.reduce((t, k) => t + k.n, 0);
    if (kids.length > 1 && sum > best.n * 1.5) best = { url: page, n: sum, follow: kids.map((k) => k.url) };
  }
  return best.n >= MIN_PDFS ? best : best.n ? `only ${best.n} PDF(s) on the best page (${best.url})` : opened ? `no paper PDFs on ${opened} page(s)` : "no question-paper link on the home page";
}

/** One place to look: a university's own site, or a college's site whose papers are filed under its university. */
type Site = { key: string; label: string; website: string; body_id: string; college?: boolean };

/** Colleges from data/colleges.csv (scripts/colleges-csv.ts), matched to their university in the catalogue by name;
 * `end` is the row the next run starts from ('' once the file is done). */
async function colleges(from: number, n: number): Promise<{ sites: Site[]; end: string }> {
  const rows = readFileSync("data/colleges.csv", "utf8").trim().split("\n").slice(1).map(parseCsvLine);
  // shortcut: reads every university's name once a run (~1,500 rows), fine for a daily job, not for a page
  const unis = await d1All<{ id: string; name: string }>("SELECT id, name FROM bodies WHERE active AND category_id = 'universities'");
  const byName = new Map(unis.map((u) => [nameKey(u.name), u.id]));
  const part = rows.slice(from, from + n);
  const sites = part.map(([, name, uni, website], i) => ({ key: String(from + i + 1), label: `${name} (${uni})`, website, body_id: byName.get(nameKey(uni)) || "", college: true }))
    .filter((c) => c.body_id && c.website);
  console.log(`${part.length - sites.length} of rows ${from + 1}–${from + part.length} skipped: their university is not in the catalogue`);
  return { sites, end: from + n >= rows.length ? "" : String(from + n) };
}

async function main() {
  const stop = DRY ? null : await d1JobStop(); if (stop) { console.log(`Not today: ${stop}`); return; }
  const meta = COLLEGES ? "findcol" : "findsrc";
  const at = JSON.parse((await d1One<{ v: string }>("SELECT v FROM d1_meta WHERE k = ?", [meta]))?.v || "{}") as { after?: string; found?: number; looked?: number };
  // universities: by id from where the last run stopped (the primary key: no table scan), those with a source skipped;
  // colleges: by row of data/colleges.csv
  const col = COLLEGES ? await colleges(Number(at.after || 0), MAX) : null;
  const sites: Site[] = col ? col.sites
    : (await d1All<Body>(`SELECT id, name, short_name, website FROM bodies b WHERE active AND category_id = 'universities' AND website IS NOT NULL AND website != ''
      AND id > ? AND NOT EXISTS (SELECT 1 FROM crawl_sources s WHERE s.body_id = b.id) ORDER BY id LIMIT ?`, [at.after || "", MAX]))
      .map((b) => ({ key: b.id, label: b.short_name || b.name, website: b.website, body_id: b.id }));
  console.log(`${DRY ? "DRY RUN — nothing is saved. " : ""}${sites.length} ${COLLEGES ? "colleges" : "universities"} to look at${at.after ? ` (after ${at.after})` : ""}`);
  let found = 0;
  for (let i = 0; i < sites.length; i += 8) { // 8 sites at a time (each site still gets its own gap between pages)
    await Promise.all(sites.slice(i, i + 8).map(async (b) => {
      const r = await search(b, b.college ? COLLEGE_EXCLUDE : undefined).catch((e) => `error: ${(e as Error).message.slice(0, 120)}`);
      if (typeof r === "string") { console.log(`-  ${b.label}: ${r}`); return; }
      found++;
      const enabled = r.n >= ENABLE_AT;
      console.log(`+  ${b.label}: ${r.n} PDF(s) at ${r.url}${r.follow ? ` (+${r.follow.length} pages)` : ""}${enabled ? "" : " — saved switched off"}`);
      if (DRY || (await d1One("SELECT 1 FROM crawl_sources WHERE url = ?", [r.url]))) return;
      const { error } = await coreClient(null).from("crawl_sources").insert({
        name: `${b.label} question papers (${new URL(r.url).hostname}) — found automatically`, url: r.url, body_id: b.body_id,
        default_program_id: null, link_pattern: "\\.pdf(\\?.*)?$", exclude_pattern: b.college ? COLLEGE_EXCLUDE : EXCLUDE,
        // shortcut: follows only the year / course pages seen today; a page added later needs the source edited (or found again)
        follow_pattern: r.follow ? `^(${r.follow.map(esc).join("|")})$` : null, max_pages: r.follow ? r.follow.length + 1 : 1,
        program_rules: [], variant_rules: [], subject_rules: [], default_variant: "Main exam", default_language: "English",
        auto_publish: false, auto_create_subjects: true, min_year: 2012, mode: "file", enabled,
        last_status: `Try: found automatically, ${r.n} PDF link(s)`,
      }).select("id");
      if (error) console.log(`   could not save: ${error.message}`);
    }));
    if (!DRY) await d1Run("INSERT INTO d1_meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v",
      [meta, JSON.stringify({ after: sites[Math.min(i + 7, sites.length - 1)].key, found: (at.found || 0) + found, looked: (at.looked || 0) + Math.min(i + 8, sites.length) })]);
  }
  // the end of the list: start again from the top next run (a site may have added a page since); colleges: the next rows
  if (!DRY && (col || sites.length < MAX)) await d1Run("INSERT INTO d1_meta (k, v) VALUES (?, json_object('after', ?)) ON CONFLICT (k) DO UPDATE SET v = json_set(v, '$.after', ?)",
    [meta, col ? col.end : "", col ? col.end : ""]);
  console.log(`${found} of ${sites.length} have a paper page`);
  process.exit(0); // open connections would otherwise keep the job waiting
}
if (process.argv[1]?.endsWith("find-sources.ts")) main().catch((e) => { console.error(e); process.exit(1); }); // not when imported (trying it by hand)
