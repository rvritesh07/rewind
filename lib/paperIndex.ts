import "server-only";
// Lists and searches of papers answered from a cached copy of the paper list, not from D1 on every page view.
// The copy (one row per paper, ~60 bytes) is read again only when the catalog changes (same "stamp" as the finder's
// catalog), so a busy day of searching and browsing costs a few thousand reads instead of hundreds of thousands.
// Names come from the catalog the site already caches. If the copy can't be had, callers fall back to D1 / Supabase.
import { unstable_cache } from "next/cache";
import type MiniSearch from "minisearch";
import type { Facet, Filters, Paper } from "./types";
import { capPerList, closest, findGroups, groups, makeIndex, type Group } from "./paperSearch";

type Packed = { v: 1; subs: string[]; vars: string[]; langs: string[]; ids: string[]; rows: number[] }; // rows: 6 per paper
const STEP = 6;
type Fetch = <T>(fn: string, args?: Record<string, unknown>, ms?: number) => Promise<T | undefined>;

async function read(fromD1: Fetch): Promise<{ index: Packed; extra: Record<string, string> }> {
  const p: Packed = { v: 1, subs: [], vars: [], langs: [], ids: [], rows: [] }; const ix = new Map<string[], Map<string, number>>();
  const at = (list: string[], k: string) => { const m = ix.get(list) || ix.set(list, new Map()).get(list)!; let i = m.get(k); if (i === undefined) { i = list.length; list.push(k); m.set(k, i); } return i; };
  for (let from = 0; from < 500_000; from += 5000) {
    const page = await fromD1<{ id: string; subject_id: string; year: number; variant: string; language: string; memory_based: number; f: number; c: number }[]>("paper_index", { from }, 15000);
    if (!page) throw new Error("paper index unavailable");
    for (const r of page) { p.ids.push(r.id); p.rows.push(at(p.subs, r.subject_id), r.year, at(p.vars, r.variant), at(p.langs, r.language), r.memory_based ? 1 : 0, (r.f ? 1 : 0) | (r.c ? 2 : 0)); }
    if (page.length < 5000) break;
  }
  const ex = (await fromD1<{ id: string; code: string | null; conducted_by: string | null }[]>("subject_extra", {}, 15000)) || [];
  return { index: p, extra: Object.fromEntries(ex.map((x) => [x.id, [x.code, x.conducted_by].filter(Boolean).join(" ")])) };
}

/** The cached copy for this catalog stamp (Vercel's data cache; ~0.5 MB). Throws if D1 can't give it. */
export const cachedIndex = (fromD1: Fetch, stamp: string) =>
  unstable_cache(() => read(fromD1), ["paper-index-v1", stamp], { revalidate: 86400 * 7, tags: ["catalog"] })();

// built once per server instance and stamp: the search index and the lookups
let memo: { key: string; ms: MiniSearch<Group>; groups: Map<string, Group>; bySub: Map<string, Group> } | null = null;
function prepared(key: string, facets: () => Facet[], extra: Record<string, string>) {
  if (memo?.key !== key) {
    const gs = groups(facets(), extra);
    memo = { key, ms: makeIndex(gs), groups: new Map(gs.map((g) => [g.id, g])), bySub: new Map(gs.map((g) => [g.subject_id, g])) };
  }
  return memo;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0); // byte order, as D1 sorts
/** One page of papers for the filters / words, in the order the D1 search gave: best fit first, then newest. */
export function listPapers(key: string, facets: () => Facet[], data: { index: Packed; extra: Record<string, string> }, f: Filters, page: number, perPage: number) {
  const { ms, groups: all, bySub } = prepared(key, facets, data.extra); const P = data.index;
  const hits = f.q ? findGroups(ms, all, f.q) : null;
  const score = hits && new Map(hits.map((h) => [h.g.id, h.score]));
  const year = f.year || hits?.[0]?.year;
  const out: { p: Paper; s: number }[] = [];
  for (let i = 0; i < P.ids.length; i++) {
    const o = i * STEP; const g0 = bySub.get(P.subs[P.rows[o]]); if (!g0) continue; // subject, class or board switched off
    const yr = P.rows[o + 1], variant = P.vars[P.rows[o + 2]];
    if ((f.category && g0.category_id !== f.category) || (f.body && g0.body_id !== f.body) || (f.program && g0.program_id !== f.program)
      || (f.subject && g0.subject_id !== f.subject) || (f.session && variant !== f.session) || (year && yr !== year)) continue;
    const s = score ? score.get(`${g0.subject_id}|${variant}`) : 0; if (s === undefined) continue;
    const flags = P.rows[o + 5];
    out.push({ s: s || 0, p: {
      id: P.ids[i], year: yr, variant, language: P.langs[P.rows[o + 3]], memory_based: P.rows[o + 4] === 1, has_solutions: false,
      file_path: flags & 1 ? "1" : null, file_size: null, downloads: 0, published: true, created_at: "", has_content: !!(flags & 2),
      category_id: g0.category_id, category: "", category_hi: null, body_id: g0.body_id, body: g0.body, body_short: g0.body_short, body_hi: g0.body_hi, body_kind: "",
      program_id: g0.program_id, program: g0.program, program_hi: g0.program_hi, subject_id: g0.subject_id, subject: g0.subject, subject_code: null, subject_hi: g0.subject_hi,
    } });
  }
  out.sort((a, b) => b.s - a.s || b.p.year - a.p.year || cmp(a.p.body_short, b.p.body_short) || cmp(a.p.program, b.p.program) || cmp(a.p.subject, b.p.subject) || cmp(a.p.variant, b.p.variant));
  // a word search shows the newest 4 papers of each list, then "+n more years" (so one list can't fill the page)
  const shown = f.q && !year ? capPerList(out, 4) : out; // 4: two full rows on phones, one row on wider screens
  const items = shown.slice((page - 1) * perPage, page * perPage).map((x) => x.p);
  return { items, hasMore: shown.length > page * perPage, total: out.length };
}

/** For a search that found nothing: the closest lists (any of the words, more typos allowed). */
export function closestLists(key: string, facets: () => Facet[], data: { index: Packed; extra: Record<string, string> }, q: string) {
  const { ms, groups: all } = prepared(key, facets, data.extra);
  return closest(ms, all, q);
}
