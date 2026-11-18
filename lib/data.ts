import type { PaperContent } from "./rebuild/types";
import "server-only";
import { db as supabase } from "./db";
import type { Category, Facet, Filters, Note, Paper } from "./types";
import { UUID } from "./util";
import { unstable_cache } from "next/cache";
import { packFacets, unpackFacets, type PackedFacets } from "./facetPack";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc(fn, args);
  if (error) { console.error(fn, error.message); return []; }
  return (data || []) as T[];
}

// The database returns at most 1,000 rows per request. The catalog has one row per board/class/subject/year/session
// (thousands), so read it page by page in a fixed order — otherwise counts are a random, shrinking subset.
const PAGE = 1000;
async function readFacets(): Promise<Facet[]> {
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
// Every page needs the catalog (footer, finder). Reading it took 7 database round trips per visit, and pages marked
// force-dynamic bypass the fetch cache — so keep the packed copy for 3 hours (each refresh reads ~2 MB from Supabase, whose free plan allows 5 GB a month) (packed, it is far under the cache's
// 2 MB item limit). A failed read throws, so an empty catalog is never cached.
const cachedPacked = unstable_cache(async () => packFacets(await readFacets()), ["catalog-facets-v2-packed"], { revalidate: 10800, tags: ["catalog"] });
export async function getFacetsPacked(): Promise<PackedFacets | null> {
  try { return await cachedPacked(); } catch (e) { console.error("facets", (e as Error).message); return null; }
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
  const sb = supabase(); if (!sb) return null;
  const { data } = await sb.rpc("get_paper_content", { p_id: id });
  return (data as PaperContent) || null;
}

export async function searchPapers(f: Filters, page = 1, perPage = 24) {
  const rows = await rpc<Paper>("search_papers_v2", {
    p_category: f.category || null,
    p_body: f.body && UUID.test(f.body) ? f.body : null,
    p_program: f.program && UUID.test(f.program) ? f.program : null,
    p_subject: f.subject && UUID.test(f.subject) ? f.subject : null,
    p_year: f.year || null,
    p_q: f.q || null,
    p_limit: perPage + 1,
    p_offset: (page - 1) * perPage,
    ...(f.session ? { p_variant: f.session } : {}),
  });
  return { items: rows.slice(0, perPage), hasMore: rows.length > perPage };
}

export async function getCategories(): Promise<Category[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.from("categories").select("id,name,name_hi,sort").eq("active", true).order("sort");
  if (error) { console.error("categories", error.message); return []; }
  return data as Category[];
}

export async function getAllIds(): Promise<{ id: string; created_at: string }[]> {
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
  if (!UUID.test(id)) return null; const sb = supabase(); if (!sb) return null;
  const { data } = await sb.rpc("paper_uploader", { p_id: id }); return (data as string) || null;
}
export const getTopContributors = (n = 8) => rpc<{ name: string; papers: number }>("top_contributors", { p_limit: n });
