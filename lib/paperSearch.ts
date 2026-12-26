// Paper search with MiniSearch (github.com/lucaong/minisearch, MIT): the same search in the search box's suggestions
// (in the browser, from the catalog it already has) and on the results page (on the server, from a cached copy of the
// paper list). Neither reads the database per search: D1's free plan allows 5M reads a day, and the old text search
// read the whole catalog (7,000+ rows, joined) on every misspelt search.
//
// What is searched is one entry per board · class · subject · session (a few thousand), not each paper: every paper in
// it has the same words. Typos are forgiven (one or two letters, by word length), word starts match ("chem"), Hindi
// and everyday short forms are turned into the names papers are stored under first (searchWords), and a year typed
// anywhere ("jac 10 maths 2023") narrows to that year instead of being searched as text.
import MiniSearch from "minisearch";
import type { Facet, Paper } from "./types";
import { searchWords } from "./searchWords";

export type Group = {
  id: string; category_id: string; body_id: string; program_id: string; subject_id: string; variant: string;
  body: string; body_short: string; body_hi: string | null; program: string; program_hi: string | null; subject: string; subject_hi: string | null;
  extra: string; n: number; byYear: Record<number, number>; // papers per year
};
const MAIN = /^main exam$/i;

/** One entry per board · class · subject · session, with how many papers it has and in which years.
 *  extra: words that aren't in the catalog (subject code, who conducts the exam), keyed by subject id. */
export function groups(facets: Facet[], extra: Record<string, string> = {}): Group[] {
  const m = new Map<string, Group>();
  for (const f of facets) {
    const variant = f.variant || ""; const id = `${f.subject_id}|${variant}`;
    const g = m.get(id);
    if (g) { g.n += f.n; g.byYear[f.year] = (g.byYear[f.year] || 0) + f.n; continue; }
    m.set(id, { id, category_id: f.category_id, body_id: f.body_id, program_id: f.program_id, subject_id: f.subject_id, variant,
      body: f.body, body_short: f.body_short, body_hi: f.body_hi, program: f.program, program_hi: f.program_hi, subject: f.subject, subject_hi: f.subject_hi,
      extra: extra[f.subject_id] || "", n: f.n, byYear: { [f.year]: f.n } });
  }
  return [...m.values()];
}

const digits = (t: string) => /^\d+$/.test(t);
export function makeIndex(gs: Group[]) {
  const ms = new MiniSearch<Group>({
    fields: ["subject", "subject_hi", "program", "program_hi", "body_short", "body", "body_hi", "session", "extra"],
    storeFields: ["n"],
    extractField: (d, f) => (f === "session" ? (MAIN.test(d.variant) ? "" : d.variant) : ((d as unknown as Record<string, string | null>)[f] ?? "")),
    searchOptions: {
      boost: { subject: 3, subject_hi: 3, body_short: 2, program: 1.5, program_hi: 1.5 },
      combineWith: "AND",
      // "chem" finds Chemistry; numbers must match whole ("10" is not "100")
      prefix: (t) => t.length >= 2 && !digits(t),
      // one slip in 5–7 letters, two in longer words ("phisics", "chemsitry"); not in short ones ("neet" isn't "nest")
      fuzzy: (t) => (digits(t) || t.length < 5 ? false : t.length >= 8 ? 0.25 : 0.2),
      // the busier lists first when the words fit equally well
      boostDocument: (_id, _t, s) => 1 + Math.log10(1 + Number(s?.n || 0)) / 8,
    },
  });
  ms.addAll(gs);
  return ms;
}

/** "JAC 10 maths 2023" → the words to search and the year. */
export function parseQuery(q: string): { text: string; year?: number } {
  const ws = searchWords(q).toLowerCase().split(/\s+/).filter(Boolean);
  const y = ws.find((w) => /^(19[89]\d|20\d\d)$/.test(w));
  return { text: ws.filter((w) => w !== y).join(" "), year: y ? Number(y) : undefined };
}

/** Nothing fits every word: the lists closest to any of them (one per subject), for "Closest matches". */
export function closest(ms: MiniSearch<Group>, all: Map<string, Group>, q: string, n = 5): Group[] {
  // numbers ("12") and 1–2 letter words alone would match hundreds of unrelated lists: only real words count here
  const text = parseQuery(q).text.split(" ").filter((w) => w.length >= 3 && !digits(w)).join(" "); if (!text) return [];
  const seen = new Set<string>(); const out: Group[] = [];
  for (const r of ms.search(text, { combineWith: "OR", fuzzy: (t) => (digits(t) || t.length < 4 ? false : 0.3) })) {
    const g = all.get(String(r.id)); const k = g && `${g.body_id}|${g.program_id}|${g.subject_id}`;
    if (!g || seen.has(k!)) continue; seen.add(k!); out.push(g); if (out.length >= n) break;
  }
  return out;
}

/** The lists that fit the words, best first (with the year, only lists that have papers in it). */
export function findGroups(ms: MiniSearch<Group>, all: Map<string, Group>, q: string): { g: Group; score: number; year?: number }[] {
  const { text, year } = parseQuery(q); if (!text) return [];
  return ms.search(text).map((r) => ({ g: all.get(String(r.id))!, score: r.score, year }))
    .filter((x) => x.g && (!year || x.g.byYear[year]));
}

/** A search that found nothing, turned into the "Request a paper" form's fields: "chemistry jac 12 2019" →
 *  board JAC, course Class 12, subject Chemistry, year 2019 (board names from the catalog; what's left is the subject). */
export function requestFromSearch(q: string, facets: Pick<Facet, "body" | "body_short">[]): { body: string; course: string; subject: string; year: string } {
  // the words as typed (the admin reads them), minus the board, class and year found in them
  const { year } = parseQuery(q); let ws = q.toLowerCase().split(/\s+/).filter((w) => w && w !== String(year));
  let body = "";
  // the longest board name whose words appear together in the search ("jee main" before "jee")
  const names = [...new Set(facets.flatMap((f) => [f.body_short, f.body]).filter(Boolean))].sort((a, b) => b.split(" ").length - a.split(" ").length);
  for (const n of names) {
    const nw = n.toLowerCase().split(/\s+/); const at = ws.findIndex((_, i) => nw.every((w, k) => ws[i + k] === w));
    if (at >= 0) { body = n; ws = [...ws.slice(0, at), ...ws.slice(at + nw.length)]; break; }
  }
  const cls = ws.map((w) => w.replace(/(st|nd|rd|th)$/, "")).find((w) => /^(?:[1-9]|1[0-2])$/.test(w));
  if (cls) ws = ws.filter((w) => w.replace(/(st|nd|rd|th)$/, "") !== cls && !/^(class|कक्षा)$/.test(w));
  const subject = ws.map((w, i) => (i && /^(of|and|the|in|for)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(" ");
  return { body, course: cls ? `Class ${cls}` : "", subject, year: year ? String(year) : "" };
}

/** Keeps the first `n` papers of each board · class · subject · session (they come newest first); the last one kept
 *  carries how many more that list has (Paper.more). */
export function capPerList<T extends { p: Paper }>(rows: T[], n: number): T[] {
  const seen = new Map<string, number>(); const last = new Map<string, T>(); const keep: T[] = [];
  for (const r of rows) { const k = `${r.p.subject_id}|${r.p.variant}`; const c = (seen.get(k) || 0) + 1; seen.set(k, c); if (c <= n) { keep.push(r); last.set(k, r); } }
  for (const [k, r] of last) { const extra = (seen.get(k) || 0) - n; if (extra > 0) r.p = { ...r.p, more: extra }; }
  return keep;
}

// English first, then with English beside another language, then Hindi: what most students here open
const langRank = (l: string) => (l === "English" ? 0 : l === "Hindi + English" ? 1 : /English/.test(l) ? 2 : l === "Hindi" ? 3 : 4);
/** One card per exam sitting: a paper set in several languages shows once (Paper.langs has them all, to switch on its page). */
export function oneSitting<T extends { p: Paper }>(rows: T[]): T[] {
  const m = new Map<string, T[]>();
  for (const r of rows) { const k = `${r.p.subject_id}|${r.p.year}|${r.p.variant}`; const g = m.get(k); if (g) g.push(r); else m.set(k, [r]); }
  return [...m.values()].map((g) => {
    if (g.length === 1) return g[0];
    g.sort((a, b) => langRank(a.p.language) - langRank(b.p.language) || a.p.language.localeCompare(b.p.language));
    return { ...g[0], p: { ...g[0].p, langs: g.map((x) => ({ id: x.p.id, language: x.p.language })) } };
  });
}
