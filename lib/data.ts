import type { PaperContent } from "./rebuild/types";
import "server-only";
import { db as supabaseRead } from "./db";
import { CORE_ON } from "./coreDb";
import { topContributors, uploaderFirstName } from "./people";
import { d1Run } from "./d1";
// papers live on Cloudflare D1. Only when D1 can't answer (e.g. its free daily limit is used up) are they read from the
// old Supabase copy, which may be a few days behind — better than an empty site. Goes away with Supabase.
const supabase = () => supabaseRead();
void CORE_ON;
import type { Category, Facet, Filters, Note, Paper } from "./types";
import { UUID } from "./util";
import { searchWords } from "./searchWords";
import { unstable_cache } from "next/cache";
import { packFacets, unpackFacets, type PackedFacets } from "./facetPack";
import { allPages } from "./allPages";
import { cachedIndex, closestLists, listPapers } from "./paperIndex";
import { facetsFrom } from "./catalogFromIndex";
import { d1One } from "./d1";

// Cloudflare data service (D1 copy, kept current by a Supabase trigger). Used only when DATA_API_URL is set; any
// error or slow answer (over 4 s) falls back to Supabase, so switching it on can't take the site down.
const DATA_API = process.env.DATA_API_URL?.replace(/\/$/, "");
const D1_FNS = new Set(["catalog_facets_v2", "search_papers_v2", "get_paper", "get_paper_content", "related_papers", "recent_papers", "papers_by_ids", "body_notes", "categories", "stamp", "all_ids", "paper_index", "subject_extra"]);
// Past D1's free daily read limit every read fails until 00:00 UTC: stop asking until then (each try costs a round
// trip before the fallback), per server instance. The data service answers 500 with D1's own message.
let d1OffUntil = 0;
const nextUtcMidnight = () => { const d = new Date(); d.setUTCHours(24, 0, 0, 0); return d.getTime(); };
async function fromD1<T>(fn: string, args: Record<string, unknown> = {}, ms = 4000): Promise<T | undefined> {
  if (!DATA_API || !D1_FNS.has(fn) || Date.now() < d1OffUntil) return undefined;
  try {
    const r = await fetch(`${DATA_API}/rpc/${fn}`, { method: "POST", headers: { "content-type": "application/json", "x-from": "site" }, body: JSON.stringify(args), signal: AbortSignal.timeout(ms), cache: "no-store" });
    if (!r.ok) {
      const msg = ((await r.json().catch(() => ({}))) as { error?: string }).error || `HTTP ${r.status}`;
      if (/daily row read limit/i.test(msg)) d1OffUntil = nextUtcMidnight();
      throw new Error(msg);
    }
    return (await r.json()) as T;
  } catch (e) { console.error(`d1 ${fn} → using Supabase:`, (e as Error).message); return undefined; }
}
/** Only D1's own answer, for unstable_cache: a failure throws, so a fallback or an empty result is never kept. */
async function d1OrThrow<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await fromD1<T>(fn, args); if (r === undefined) throw new Error(`d1 ${fn} unavailable`); return r;
}

// A paper asked for by id must exist: if the copy doesn't have it yet (the mirror is a moment behind, or missed it),
// ask Supabase rather than show "not found".
const MUST_FIND = new Set(["get_paper", "papers_by_ids"]);
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T[]> {
  const viaD1 = await fromD1<T[]>(fn, args);
  if (viaD1 && !(MUST_FIND.has(fn) && viaD1.length < (Array.isArray(args.p_ids) ? args.p_ids.length : 1))) return viaD1;
  return sbRpc<T>(fn, args);
}
async function sbRpc<T>(fn: string, args: Record<string, unknown>): Promise<T[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc(fn, args);
  if (error) { console.error(fn, error.message); return []; }
  return (data || []) as T[];
}

// The database returns at most 1,000 rows per request. The catalog has one row per board/class/subject/year/session
// (thousands), so read it page by page in a fixed order — otherwise counts are a random, shrinking subset.
const PAGE = 1000;
// D1 is the live catalog. Supabase is the old copy (frozen since the move to Cloudflare): it may fill in for a few minutes
// when D1 is slow, but is never kept for long — once it was cached for days and the site showed old totals.
async function readFacets(): Promise<Facet[]> {
  for (let i = 0; i < 2; i++) { const viaD1 = await fromD1<Facet[]>("catalog_facets_v2", {}, 15000); if (viaD1?.length) return viaD1; }
  throw new Error("D1 catalog unavailable");
}
async function readFacetsOld(): Promise<Facet[]> {
  const sb = supabase(); if (!sb) return [];
  const out: Facet[] = [];
  for (let from = 0; from < 200_000; from += PAGE) {
    const { data, error } = await sb.rpc("catalog_facets_v2")
      .order("category_id").order("body_id").order("program_id").order("subject_id").order("year").order("variant")
      .range(from, from + PAGE - 1);
    if (error) { console.error("catalog_facets_v2", error.message); throw new Error(error.message); }
    out.push(...((data || []) as Facet[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}
// Every page needs the catalog (footer, finder). Reading it costs ~2 MB of Supabase egress (free plan: 5 GB a month), so
// it is kept until the catalog actually changes: a tiny "stamp" (number of published papers + the newest one's time)
// is checked at most every 3 hours (each check and re-read costs ~20–30k D1 rows; free plan: 5M a day), and the full catalog is read again only when the stamp is different. New papers
// therefore show up in the finder within ~3 hours (admin edits clear it at once), while an unchanged catalog is never re-read. A failed read throws,
// so an empty catalog is never cached.
const cachedStamp = unstable_cache(async () => {
  const st = await fromD1<{ n: number; newest: string | null; cat?: number }>("stamp"); if (st) return `${st.n}-${st.newest ?? ""}-${st.cat ?? ""}`;
  const sb = supabase(); if (!sb) return "none";
  const [{ count }, { data }] = await Promise.all([
    sb.from("papers").select("id", { count: "exact", head: true }).eq("published", true),
    sb.from("papers").select("created_at").eq("published", true).order("created_at", { ascending: false }).limit(1),
  ]);
  return `${count ?? 0}-${(data?.[0] as { created_at?: string } | undefined)?.created_at ?? ""}`;
}, ["catalog-stamp"], { revalidate: 10_800, tags: ["catalog"] });
// The quick check: one number the database moves whenever the catalog changes (d1/schema.sql catalog_version). One read,
// every 5 minutes, so new papers reach lists and search within ~5 minutes. Until that table exists, the old 3-hour check.
const quickStamp = unstable_cache(async () => {
  const r = await d1One<{ v: number }>("SELECT v FROM catalog_version WHERE id = 1").catch(() => null);
  return r ? `v${r.v}` : null;
}, ["catalog-version"], { revalidate: 300, tags: ["catalog"] });
const catalogStamp = async () => (await quickStamp().catch(() => null)) ?? cachedStamp();
export async function getFacetsPacked(): Promise<PackedFacets | null> {
  try {
    const stamp = await catalogStamp().catch(() => "fallback");
    // built from the cached paper list (~9k reads when the catalog changes); the old joined count only if that fails
    try { if (stamp !== "fallback" && stamp !== "none" && DATA_API) return await unstable_cache(async () => packFacets(facetsFrom(await cachedIndex(fromD1, stamp))), ["catalog-facets-v5", stamp], { revalidate: 86400 * 7, tags: ["catalog"] })(); }
    catch (e) { console.error("catalog from the paper list:", (e as Error).message); }
    try { return await unstable_cache(async () => packFacets(await readFacets()), ["catalog-facets-v4-packed", stamp], { revalidate: 86400 * 7, tags: ["catalog"] })(); }
    catch { return await unstable_cache(async () => packFacets(await readFacetsOld()), ["catalog-facets-old"], { revalidate: 600, tags: ["catalog"] })(); }
  } catch (e) { console.error("facets", (e as Error).message); return null; }
}
export async function getFacets(): Promise<Facet[]> { return unpackFacets(await getFacetsPacked()); }
export const getRecent = (n = 8) => rpc<Paper>("recent_papers", { p_limit: n });
export const getRelated = (id: string, n = 12) => rpc<Paper>("related_papers", { p_id: id, p_limit: n });
export const getNotes = (bodyId: string) => (UUID.test(bodyId) ? rpc<Note>("body_notes", { p_body: bodyId }) : Promise.resolve([]));
export const getPapersByIds = (ids: string[]) => rpc<Paper>("papers_by_ids", { p_ids: ids.filter((x) => UUID.test(x)) });

export async function getPaper(id: string): Promise<Paper | null> {
  if (!UUID.test(id)) return null;
  return (await rpc<Paper>("get_paper", { p_id: id }))[0] || null;
}

export async function getPaperContent(id: string): Promise<PaperContent | null> {
  if (!UUID.test(id)) return null;
  const viaD1 = await fromD1<PaperContent | null>("get_paper_content", { p_id: id }); if (viaD1) return viaD1; // none there: Supabase may have it
  const sb = supabase(); if (!sb) return null;
  const { data } = await sb.rpc("get_paper_content", { p_id: id });
  return (data as PaperContent) || null;
}

// A list (filters, page, typed words) is the same for everyone, and without words it sorts every matching paper (all
// ~7k for /papers), so D1's answer is kept 10 minutes. The Supabase fallback is never kept.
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

/** A search found nothing: the closest lists to offer instead (empty if the cached list can't be had). */
export async function closestToSearch(q: string) {
  if (!DATA_API) return [];
  try {
    const stamp = await catalogStamp(); if (stamp === "none") return [];
    const [packed, data] = await Promise.all([getFacetsPacked(), cachedIndex(fromD1, stamp)]); if (!packed) return [];
    return closestLists(`${stamp}|${packed.rows.length}`, () => unpackFacets(packed), data, q);
  } catch { return []; }
}

export async function searchPapers(f: Filters, page = 1, perPage = 24) {
  const fast = await fromIndex(f, page, perPage);
  if (fast) { if (f.q && page === 1) logSearch(f.q, Math.min(fast.total, perPage + 1)); return { items: fast.items, hasMore: fast.hasMore, total: fast.total as number | undefined }; }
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
const searchRows = (args: Record<string, unknown>) => cachedSearch(args).catch(() => sbRpc<Paper>("search_papers_v2", args));

// What students search for, and how often it finds nothing — so missing papers can be added. Only the words typed
// (no user, no IP). Never slows or breaks the search: fire and forget.
function logSearch(q: string, results: number) {
  const lang = /[ऀ-ॿ]/.test(q) ? "hi" : "en";
  if (CORE_ON) { void d1Run("INSERT INTO search_log (q, results, lang) VALUES (?, ?, ?)", [q.slice(0, 80).toLowerCase().trim(), results, lang]).catch((e) => console.error("search_log", (e as Error).message)); return; }
  const sb = supabase(); if (!sb) return;
  void sb.from("search_log").insert({ q: q.slice(0, 80).toLowerCase().trim(), results, lang }).then(({ error }) => { if (error) console.error("search_log", error.message); });
}

export async function getCategories(): Promise<Category[]> {
  const viaD1 = await fromD1<Category[]>("categories"); if (viaD1?.length) return viaD1;
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.from("categories").select("id,name,name_hi,sort").eq("active", true).order("sort");
  if (error) { console.error("categories", error.message); return []; }
  return data as Category[];
}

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
  if (DATA_API) { const ids = await cachedIds().catch(() => null); if (ids) return ids; }
  const sb = supabase();
  if (!sb) return [];
  const out: { id: string; created_at: string }[] = [];
  for (let from = 0; from < 200_000; from += PAGE) {
    const { data, error } = await sb.from("papers").select("id,created_at").eq("published", true).order("id").range(from, from + PAGE - 1);
    if (error) { console.error("sitemap ids", error.message); break; }
    out.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

// Credit for students who share papers (first name only), and the leaderboard.
export async function getUploader(id: string): Promise<string | null> {
  if (!UUID.test(id)) return null;
  if (CORE_ON) return uploaderFirstName(id).catch(() => null);
  const sb = supabase(); if (!sb) return null;
  const { data } = await sb.rpc("paper_uploader", { p_id: id }); return (data as string) || null;
}
export const getTopContributors = (n = 8) => (CORE_ON ? topContributors(n).catch(() => []) : rpc<{ name: string; papers: number }>("top_contributors", { p_limit: n }));
