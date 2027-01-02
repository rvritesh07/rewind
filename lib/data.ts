import type { PaperContent } from "./rebuild/types";
import "server-only";
import { topContributors, uploaderFirstName } from "./people";
import { d1All, d1Run } from "./d1";
// Papers live on Cloudflare D1 (read through the data service below). When it can't answer, a page gets the last good
// answer this server had for the same question (kept in memory), or nothing.
import type { Category, Facet, Filters, Note, Paper } from "./types";
import { UUID } from "./util";
import { searchWords } from "./searchWords";
import { unstable_cache } from "next/cache";
import { packFacets, unpackFacets, type PackedFacets } from "./facetPack";
import { allPages } from "./allPages";
import { cachedIndex, listPapers, searchedSubjects } from "./paperIndex";
import { oneSitting } from "./paperSearch";
import { facetsFrom } from "./catalogFromIndex";
import { d1One } from "./d1";
import { dataFetch } from "./dataFetch";

// Cloudflare data service (D1). Used when DATA_API_URL is set (always, on the live site).
const DATA_API = process.env.DATA_API_URL?.replace(/\/$/, "");
const D1_FNS = new Set(["catalog_facets_v2", "search_papers_v2", "get_paper", "get_paper_content", "related_papers", "recent_papers", "papers_by_ids", "body_notes", "categories", "stamp", "all_ids", "paper_index", "subject_extra"]);
// Past D1's free daily read limit every read fails until 00:00 UTC: stop asking until then (each try costs a round
// trip), per server instance. The data service answers 500 with D1's own message.
let d1OffUntil = 0;
const nextUtcMidnight = () => { const d = new Date(); d.setUTCHours(24, 0, 0, 0); return d.getTime(); };
async function fromD1<T>(fn: string, args: Record<string, unknown> = {}, ms = 4000): Promise<T | undefined> {
  if (!DATA_API || !D1_FNS.has(fn) || Date.now() < d1OffUntil) return undefined;
  try {
    const r = await dataFetch(`${DATA_API}/rpc/${fn}`, { method: "POST", headers: { "content-type": "application/json", "x-from": "site" }, body: JSON.stringify(args), signal: AbortSignal.timeout(ms), cache: "no-store" });
    if (!r.ok) {
      const msg = ((await r.json().catch(() => ({}))) as { error?: string }).error || `HTTP ${r.status}`;
      if (/daily row read limit/i.test(msg)) d1OffUntil = nextUtcMidnight();
      throw new Error(msg);
    }
    return (await r.json()) as T;
  } catch (e) { console.error(`d1 ${fn}:`, (e as Error).message); return undefined; }
}
/** Only D1's own answer, for unstable_cache: a failure throws, so an empty result is never kept. */
async function d1OrThrow<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await fromD1<T>(fn, args); if (r === undefined) throw new Error(`d1 ${fn} unavailable`); return r;
}

// The last good answer per question, for when D1 is slow or out of its daily allowance (this server instance only,
// up to 300 answers). shortcut: memory per instance, a fresh instance has none; a shared cache if this proves too thin.
const lastGood = new Map<string, unknown>();
function remember<T>(k: string, v: T): T { lastGood.delete(k); lastGood.set(k, v); if (lastGood.size > 300) lastGood.delete(lastGood.keys().next().value as string); return v; }

/** One D1 function: tried twice (the second time with more patience), then the last good answer, then nothing. */
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T[]> {
  const k = `${fn}:${JSON.stringify(args)}`;
  const got = (await fromD1<T[]>(fn, args)) ?? (await fromD1<T[]>(fn, args, 8000));
  if (got) return remember(k, got);
  // an error, not an empty answer: "paper not found" for a paper, an emptied list (and its copy on the phone) for saved
  if ((fn === "get_paper" || fn === "papers_by_ids") && !lastGood.has(k)) throw new Error("papers unavailable");
  return (lastGood.get(k) as T[] | undefined) ?? [];
}

// The database returns at most 1,000 rows per request. The catalog has one row per board/class/subject/year/session
// (thousands), so read it page by page in a fixed order — otherwise counts are a random, shrinking subset.
const PAGE = 1000;
// D1 is the live catalog.
async function readFacets(): Promise<Facet[]> {
  for (let i = 0; i < 2; i++) { const viaD1 = await fromD1<Facet[]>("catalog_facets_v2", {}, 15000); if (viaD1?.length) return viaD1; }
  throw new Error("D1 catalog unavailable");
}
// Every page needs the catalog (footer, finder). Reading it costs ~2 MB from D1, so
// it is kept until the catalog actually changes: a tiny "stamp" (number of published papers + the newest one's time)
// is checked at most every 3 hours (each check and re-read costs ~20–30k D1 rows; free plan: 5M a day), and the full catalog is read again only when the stamp is different. New papers
// therefore show up in the finder within ~3 hours (admin edits clear it at once), while an unchanged catalog is never re-read. A failed read throws,
// so an empty catalog is never cached.
const cachedStamp = unstable_cache(async () => {
  const st = await fromD1<{ n: number; newest: string | null; cat?: number }>("stamp"); if (st) return `${st.n}-${st.newest ?? ""}-${st.cat ?? ""}`;
  throw new Error("D1 stamp unavailable"); // not cached: asked again next time
}, ["catalog-stamp"], { revalidate: 10_800, tags: ["catalog"] });
// The quick check: one number the database moves whenever the catalog changes (d1/schema.sql catalog_version). One read.
// Until that table exists, the old 3-hour check.
// Every new number is a new key for the whole paper list and the facets built from it (cachedIndex, facetsPacked), so
// each change makes the next visitor wait while all ~19k papers are read from D1 again. The crawler and the AI reviewer
// publish papers all day, so at 5 minutes that rebuild ran about twelve times an hour and the site crawled, and at
// half an hour it still rebuilt about fifty times a day. Six hours caps it at four: new papers reach lists and search
// within a few hours, which no student notices, and the rebuild stops landing on a visitor's page load.
const quickStamp = unstable_cache(async () => {
  const r = await d1One<{ v: number }>("SELECT v FROM catalog_version WHERE id = 1").catch(() => null);
  return r ? `v${r.v}` : null;
}, ["catalog-version"], { revalidate: 21_600, tags: ["catalog"] });
// Six hours is too long after an import: JEE Main's 766 papers went live and lists kept showing the 88 that were in when
// the last check fell. So a crawl that published something says when it has finished (scripts/crawl.ts), and lists
// follow within minutes: one more rebuild per import, not one per paper.
let lastRelease = "0";
const released = unstable_cache(async () => (await d1One<{ v: string }>("SELECT v FROM d1_meta WHERE k = 'release'"))?.v ?? "0", ["catalog-release"], { revalidate: 300, tags: ["catalog"] });
const catalogStamp = async () => {
  const v = await quickStamp().catch(() => null); if (!v) return cachedStamp();
  lastRelease = await released().catch(() => lastRelease); return `${v}.${lastRelease}`;
};
let lastFacets: PackedFacets | null = null; // the last catalog this server built, for when D1 can't answer
// The catalog is ~2 MB, and the cache that holds it lives in R2: fetching it again for every page view is most of
// what makes a page wait, even when nothing has changed. This server keeps the one it last built for a minute, so a
// burst of visitors shares a single read. A newly published paper is at most a minute later than it would have been.
let memo: { at: number; p: PackedFacets } | null = null;
const MEMO_MS = 60_000;
export async function getFacetsPacked(): Promise<PackedFacets | null> {
  if (memo && Date.now() - memo.at < MEMO_MS) return memo.p;
  const p = await facetsPacked();
  if (p) { lastFacets = p; memo = { at: Date.now(), p }; }
  return p ?? lastFacets;
}
async function facetsPacked(): Promise<PackedFacets | null> {
  try {
    const stamp = await catalogStamp().catch(() => "fallback");
    // built from the cached paper list (~9k reads when the catalog changes); the old joined count only if that fails
    try { if (stamp !== "fallback" && stamp !== "none" && DATA_API) return await unstable_cache(async () => packFacets(facetsFrom(await cachedIndex(fromD1, stamp))), ["catalog-facets-v5", stamp], { revalidate: 86400 * 7, tags: ["catalog"] })(); }
    catch (e) { console.error("catalog from the paper list:", (e as Error).message); }
    return await unstable_cache(async () => packFacets(await readFacets()), ["catalog-facets-v4-packed", stamp], { revalidate: 86400 * 7, tags: ["catalog"] })();
  } catch (e) { console.error("facets", (e as Error).message); return null; }
}
export async function getFacets(): Promise<Facet[]> { return unpackFacets(await getFacetsPacked()); }
export const getRecent = (n = 8) => rpc<Paper>("recent_papers", { p_limit: n });
export const getNotes = (bodyId: string) => (UUID.test(bodyId) ? rpc<Note>("body_notes", { p_body: bodyId }) : Promise.resolve([]));
export const getPapersByIds = (ids: string[]) => rpc<Paper>("papers_by_ids", { p_ids: ids.filter((x) => UUID.test(x)) });

export async function getPaper(id: string): Promise<Paper | null> {
  if (!UUID.test(id)) return null;
  return (await rpc<Paper>("get_paper", { p_id: id }))[0] || null;
}

export async function getPaperContent(id: string): Promise<PaperContent | null> {
  if (!UUID.test(id)) return null;
  return (await fromD1<PaperContent | null>("get_paper_content", { p_id: id })) || null;
}

// A list (filters, page, typed words) is the same for everyone, and without words it sorts every matching paper (all
// ~7k for /papers), so D1's answer is kept 10 minutes.
const cachedSearch = unstable_cache((args: Record<string, unknown>) => d1OrThrow<Paper[]>("search_papers_v2", args), ["search-v2"], { revalidate: 600, tags: ["catalog"] });
// Lists and searches from the cached paper list (no D1 reads per view); null if it can't be had.
async function fromIndex(f: Filters, page: number, perPage: number) {
  if (!DATA_API) return null;
  try {
    const stamp = await catalogStamp(); if (stamp === "none") return null;
    const [packed, data] = await Promise.all([getFacetsPacked(), cachedIndex(fromD1, stamp)]);
    if (!packed) return null;
    return listPapers(`${stamp}|${packed.rows.length}`, () => unpackFacets(packed), data, f, page, perPage);
  } catch (e) { console.error("paper index → D1 search:", (e as Error).message); return null; }
}

// "Recently added" (nothing picked or typed): the papers newest to Rewind first. The paper list behind the other
// lists has no add date, so these come from D1 (an indexed read of one page), kept until the catalog changes.
const recentPage = (stamp: string, page: number, perPage: number) => unstable_cache(
  () => d1OrThrow<Paper[]>("recent_papers", { p_limit: perPage + 1, p_offset: (page - 1) * perPage }),
  ["recent-added-v1", stamp, String(page), String(perPage)], { revalidate: 3600, tags: ["catalog"] })();

export async function searchPapers(f: Filters, page = 1, perPage = 24) {
  const fast = await fromIndex(f, page, perPage);
  if (fast && !Object.values(f).some(Boolean) && page <= 80) {
    try {
      const rows = await recentPage(await catalogStamp(), page, perPage);
      if (rows.length) return { items: oneSitting(rows.slice(0, perPage).map((p) => ({ p }))).map((r) => ({ ...r.p, langs: undefined })), // (this page only knows some of its languages)
        hasMore: rows.length > perPage, total: fast.total as number | undefined };
    } catch (e) { console.error("recently added:", (e as Error).message); } // the year-ordered list below still works
  }
  // logged: how many were found, 0 for none, -1 when only the closest could be shown (a word, like the year, was missing)
  if (fast) { if (f.q && page === 1) logSearch(f.q, fast.missed.length && fast.total ? -1 : Math.min(fast.total, perPage + 1)); return { items: fast.items, hasMore: fast.hasMore, total: fast.total as number | undefined, missed: fast.missed, fixed: fast.fixed }; }
  const rows = await searchRows({
    p_category: f.category || null,
    p_body: f.body && UUID.test(f.body) ? f.body : null,
    p_program: f.program && UUID.test(f.program) ? f.program : null,
    p_subject: f.subject && UUID.test(f.subject) ? f.subject : null,
    p_year: f.year || null,
    p_q: (f.q && (searchWords(f.q) || f.q)) || null,
    p_limit: perPage + 1,
    p_offset: (page - 1) * perPage,
    ...(f.session ? { p_variant: f.session } : {}),
  });
  if (f.q && page === 1) logSearch(f.q, rows.length > perPage ? perPage + 1 : rows.length);
  return { items: rows.slice(0, perPage), hasMore: rows.length > perPage, total: undefined as number | undefined };
}
const searchRows = (args: Record<string, unknown>) => cachedSearch(args).catch(() => rpc<Paper>("search_papers_v2", args)); // D1 down: the last good list

// What students search for, and how often it finds nothing — so missing papers can be added. Only the words typed
// (no user, no IP). Never slows or breaks the search: fire and forget.
function logSearch(q: string, results: number) {
  const lang = /[ऀ-ॿ]/.test(q) ? "hi" : "en";
  void d1Run("INSERT INTO search_log (q, results, lang) VALUES (?, ?, ?)", [q.slice(0, 80).toLowerCase().trim(), results, lang]).catch((e) => console.error("search_log", (e as Error).message));
}

export const getCategories = () => rpc<Category>("categories");

/** Every published paper's id, from the cached paper list (no database reads); null if that list can't be had. */
export async function getIndexIds(): Promise<string[] | null> {
  if (!DATA_API) return null;
  try { const stamp = await catalogStamp(); if (stamp === "none") return null; return (await cachedIndex(fromD1, stamp)).index.ids; } catch (e) { console.error("paper ids from the cached list:", (e as Error).message); return null; }
}
// The sitemap's list of every paper: read page by page after the last id ("after"; "from" is for a data service that
// doesn't know "after" yet), and kept an hour — reading it with OFFSET on every request cost ~36k D1 rows each time.
// shortcut: one cache entry holds every id (~80 bytes each; the cache takes 2 MB), split it past ~20,000 papers.
type Id = { id: string; created_at: string };
const cachedIds = unstable_cache(() => allPages((q) => d1OrThrow<Id[]>("all_ids", q), PAGE), ["sitemap-ids"], { revalidate: 3600, tags: ["catalog"] });
export async function getAllIds(): Promise<Id[]> {
  const out = await cachedIds().catch(() => [] as Id[]);
  return out;
}

// Credit for students who share papers (first name only), and the leaderboard.
export async function getUploader(id: string): Promise<string | null> {
  if (!UUID.test(id)) return null;
  return uploaderFirstName(id).catch(() => null);
}
export const getTopContributors = (n = 8) => topContributors(n).catch(() => []);

/** The subjects students download most (the home page adds them up by class), for the quick links under the home search. One grouped read,
 *  kept a day (it reads every paper, 30k rows, and hardly changes; so not again for each new paper); [] when it can't be had (the home page then uses paper counts). */
const cachedPopular = unstable_cache(async () => d1All<{ s: string; d: number }>(
  "SELECT subject_id s, SUM(downloads) d FROM papers WHERE published AND downloads > 0 GROUP BY 1 ORDER BY d DESC LIMIT 60"), ["popular-subjects-v1"], { revalidate: 86400 });
export async function popularSubjects() { try { return await cachedPopular(); } catch { return []; } }

// a week of searches, read once a day by its time index (not tied to the catalog: a new paper doesn't read it again)
const weekOfSearches = unstable_cache(async () => d1All<{ q: string; n: number }>(
  "SELECT q, COUNT(*) n FROM search_log WHERE created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days') GROUP BY q ORDER BY n DESC LIMIT 400"), ["week-of-searches-v1"], { revalidate: 86400 });
/** The subjects students searched for this week, most asked first; [] when it can't be had. */
export async function searchedThisWeek(): Promise<string[]> {
  try {
    const stamp = await catalogStamp(); if (stamp === "none") return [];
    const [packed, data, week] = await Promise.all([getFacetsPacked(), cachedIndex(fromD1, stamp), weekOfSearches()]); if (!packed) return [];
    return searchedSubjects(`${stamp}|${packed.rows.length}`, () => unpackFacets(packed), data.extra, week);
  } catch { return []; }
}

/** Revi's quick suggestions, the same for everyone: the papers the most students used Revi on (two or more students
 *  each), then the most downloaded papers to fill up. Names come from the papers themselves, never from what a student
 *  sent. One small grouped read each, kept 6 hours; [] when it can't be had. */
const cachedReviTop = unstable_cache(async () => {
  const used = await d1All<{ id: string }>("SELECT ref_id id FROM revi_history WHERE kind = 'paper' GROUP BY ref_id HAVING COUNT(*) >= 2 ORDER BY COUNT(*) DESC LIMIT 8").catch(() => []);
  const top = used.length >= 6 ? [] : await d1All<{ id: string }>("SELECT id FROM papers WHERE published AND downloads > 0 ORDER BY downloads DESC LIMIT 8").catch(() => []);
  const ids = [...new Set([...used, ...top].map((r) => r.id))].slice(0, 6);
  const papers = ids.length ? await getPapersByIds(ids) : [];
  return ids.map((id) => papers.find((p) => p.id === id)).filter((p): p is Paper => !!p)
    .map((p) => ({ id: p.id, title: `${p.body_short || p.body} ${p.subject} ${p.year}`, title_hi: `${p.body_short || p.body} ${p.subject_hi || p.subject} ${p.year}` }));
}, ["revi-top-v1"], { revalidate: 21600, tags: ["catalog"] });
export async function reviSuggestions() { try { return await cachedReviTop(); } catch { return []; } }
