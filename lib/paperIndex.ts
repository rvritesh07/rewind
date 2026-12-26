import "server-only";
// Lists and searches of papers answered from a cached copy of the paper list, not from D1 on every page view.
// The copy (one row per paper, ~60 bytes) is read again only when the catalog changes (same "stamp" as the finder's
// catalog), so a busy day of searching and browsing costs a few thousand reads instead of hundreds of thousands.
// Names come from the catalog the site already caches. If the copy can't be had, callers read D1 directly.
import type MiniSearch from "minisearch";
import type { Facet, Filters, Paper } from "./types";
import { d1Batch } from "./d1";
import { r2Get, r2Put } from "./r2";
import { capPerList, closest, findGroups, groups, makeIndex, oneSitting, type Group } from "./paperSearch";

import { facetsFrom, STEP, type Names, type Packed } from "./catalogFromIndex";
type Fetch = <T>(fn: string, args?: Record<string, unknown>, ms?: number) => Promise<T | undefined>;

async function read(fromD1: Fetch): Promise<{ index: Packed; extra: Record<string, string>; names?: Names }> {
  const p: Packed = { v: 1, subs: [], vars: [], langs: [], ids: [], rows: [] }; const ix = new Map<string[], Map<string, number>>();
  const at = (list: string[], k: string) => { const m = ix.get(list) || ix.set(list, new Map()).get(list)!; let i = m.get(k); if (i === undefined) { i = list.length; list.push(k); m.set(k, i); } return i; };
  // asked for by the last id of the page before, not by a count to skip: OFFSET made the database read every earlier
  // row again on every page, which was the most expensive read it does all day
  // "from" goes along with it so that a data service not yet deployed with "after" still pages correctly
  for (let after = "", from = 0, guard = 0; guard < 100; guard++, from += 5000) {
    const page = await fromD1<{ id: string; subject_id: string; year: number; variant: string; language: string; memory_based: number; f: number; c: number }[]>("paper_index", { after, from }, 15000);
    if (!page) throw new Error("paper index unavailable");
    for (const r of page) { p.ids.push(r.id); p.rows.push(at(p.subs, r.subject_id), r.year, at(p.vars, r.variant), at(p.langs, r.language), r.memory_based ? 1 : 0, (r.f ? 1 : 0) | (r.c ? 2 : 0)); }
    if (page.length < 5000) break;
    after = page[page.length - 1].id;
  }
  // the names of every switched-on category, board, class and subject: ~2k small rows, read with the list (one round trip)
  const got = await d1Batch([
    { sql: "SELECT id FROM categories WHERE active" },
    { sql: "SELECT id, category_id c, name n, COALESCE(short_name, name) s, name_hi h, conducted_by cb FROM bodies WHERE active" },
    { sql: "SELECT id, body_id b, name n, name_hi h FROM programs WHERE active" },
    { sql: "SELECT id, program_id g, name n, name_hi h, code FROM subjects WHERE active" },
  ]).catch((e) => { console.error("catalog names:", (e as Error).message); return null; });
  if (!got) { // names unavailable: the list still works for search (the finder keeps its older catalog)
    const ex = (await fromD1<{ id: string; code: string | null; conducted_by: string | null }[]>("subject_extra", {}, 15000)) || [];
    return { index: p, extra: Object.fromEntries(ex.map((x) => [x.id, [x.code, x.conducted_by].filter(Boolean).join(" ")])), names: undefined };
  }
  const [cats, bodies, progs, subs] = got as [{ id: string }[], { id: string; c: string; n: string; s: string; h: string | null; cb: string | null }[], { id: string; b: string; n: string; h: string | null }[], { id: string; g: string; n: string; h: string | null; code: string | null }[]];
  const live = new Set(cats.map((c) => c.id)); const B = new Map(bodies.filter((b) => live.has(b.c)).map((b) => [b.id, b]));
  const G = new Map(progs.filter((g) => B.has(g.b)).map((g) => [g.id, g]));
  const names: Names = {};
  for (const x of subs) { const g = G.get(x.g); const b = g && B.get(g.b); if (!g || !b) continue;
    names[x.id] = [b.c, b.id, b.n, b.s, b.h, g.id, g.n, g.h, x.n, x.h]; }
  const extra = Object.fromEntries(subs.map((x) => { const g = G.get(x.g), b = g && B.get(g.b); return [x.id, [x.code, b?.cb].filter(Boolean).join(" ")]; }));
  return { index: p, extra, names };
}


type Index = Awaited<ReturnType<typeof read>>;
const FILE = "r2/cache/paper-index.json";
let hot: { stamp: string; v: Index } | null = null; // this isolate's copy, so a warm one costs nothing at all

/** The cached copy for this catalog stamp. Throws if D1 can't give it.
 *
 *  Kept in R2, not in Next's data cache. The copy was ~0.5 MB when this was written; at 21,000 papers it is 5.5 MB,
 *  and Next refuses to store anything over 2 MB. It did not fail loudly — it just stopped caching, so every page view
 *  rebuilt the whole list from D1 again. R2 has no such ceiling, so this cannot come back as the catalog grows.
 *  One file holding its own stamp: a new catalog overwrites it, so old copies never pile up. */
export async function cachedIndex(fromD1: Fetch, stamp: string): Promise<Index> {
  if (hot?.stamp === stamp) return hot.v;
  try {
    const r = await r2Get(FILE);
    if (r.ok) {
      const j = (await r.json()) as { stamp?: string; v?: Index };
      if (j?.stamp === stamp && j.v) { hot = { stamp, v: j.v }; return j.v; }
    }
  } catch { /* no copy, or it couldn't be read: build it again below */ }
  const v = await read(fromD1);
  hot = { stamp, v };
  // stored for the next isolate; a failure here only costs the next one a rebuild, so it must never fail the page
  await r2Put(FILE, new TextEncoder().encode(JSON.stringify({ stamp, v })), "application/json").catch((e) => console.error("paper index store:", (e as Error).message));
  return v;
}

// built once per server instance and stamp: the lookups, and the word index only when words are searched (building it
// took most of a first visit's time on a fresh server, and lists picked in the finder never use it)
type Memo = { key: string; gs: Group[]; ix: MiniSearch<Group> | null; groups: Map<string, Group>; bySub: Map<string, Group> };
let memo: Memo | null = null;
function prepared(key: string, facets: () => Facet[], extra: Record<string, string>) {
  if (memo?.key !== key) {
    const gs = groups(facets(), extra);
    memo = { key, gs, ix: null, groups: new Map(gs.map((g) => [g.id, g])), bySub: new Map(gs.map((g) => [g.subject_id, g])) };
  }
  const m = memo;
  return { ...m, get ms() { return (m.ix ??= makeIndex(m.gs)); } };
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0); // byte order, as D1 sorts
/** One page of papers for the filters / words, in the order the D1 search gave: best fit first, then newest. */
export function listPapers(key: string, facets: () => Facet[], data: { index: Packed; extra: Record<string, string> }, f: Filters, page: number, perPage: number) {
  const pr = prepared(key, facets, data.extra); const { groups: all, bySub } = pr; const P = data.index;
  const hits = f.q ? findGroups(pr.ms, all, f.q) : null; // the word index is built only here, when words were typed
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
  const cards = oneSitting(out);
  const shown = f.q && !year ? capPerList(cards, 4) : cards; // 4: two full rows on phones, one row on wider screens
  const items = shown.slice((page - 1) * perPage, page * perPage).map((x) => x.p);
  return { items, hasMore: shown.length > page * perPage, total: out.length };
}

/** For a search that found nothing: the closest lists (any of the words, more typos allowed). */
export function closestLists(key: string, facets: () => Facet[], data: { index: Packed; extra: Record<string, string> }, q: string) {
  const { ms, groups: all } = prepared(key, facets, data.extra);
  return closest(ms, all, q);
}
