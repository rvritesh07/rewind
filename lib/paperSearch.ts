// The paper search: the same one in the search box's suggestions (in the browser, from the catalog it already has) and on
// the results page (on the server, from a cached copy of the paper list). Neither reads the database per search.
//
// It reads a search the way a person would. "btu ka science ka paper" → small talk ("ka", "paper") is dropped, "btu" is
// Bikaner Technical University (initials, nicknames and cities: lib/searchWords), "science" a subject. Class, semester,
// paper and MJ/MN numbers are made one word on both sides ("3rd sem", "Semester III" → sem3; "xii", "12th" → class12), so a
// 12 in "Class 12" never matches "MJ-12". A word that isn't in the catalog is put right by its sound and spelling
// ("sainec" → science), or cut in two ("jacmath"). Then every list (board · class · subject · session) is scored by the
// words it has. Lists with all of them win; when none has, those with the most telling ones are shown and the words left
// out are named, so a search is never a dead end and never pretends to have found something it hasn't.
import type { Facet, Paper } from "./types";
import { boardNames, INSTEAD, isFiller, KNOWN_EXAMS, phrases, wordFor } from "./searchWords";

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

// ---- words, the same way on both sides
const ROMAN: Record<string, string> = { i: "1", ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10", xi: "11", xii: "12" };
const NUM = "(\\d{1,2}|viii|vii|iii|iv|vi|ix|ii|xii|xi|x|v|i)(?:st|nd|rd|th)?", num = (n: string) => ROMAN[n] || String(Number(n));
const re = (s: string, f = "g") => new RegExp(`(?<![\\p{L}\\p{N}])${s}(?![\\p{L}\\p{N}])`, `${f}u`);
const DEGREE: [RegExp, string][] = [[re("d\\.?\\s?e?l\\.?\\s?ed\\.?"), "deled"], [re("b\\.?\\s?p\\.?\\s?ed\\.?"), "bped"], [re("ll\\.?\\s?(b|m)\\.?"), "ll$1"], [re("ph\\.?\\s?d\\.?"), "phd"],
  [re("(b|m)\\.?\\s?(sc|com|ed|tech|pharm|lib|arch|phil|voc|des)\\.?(?:\\.?it)?"), "$1$2"], [re("(b|m)\\.\\s?a\\.?|(b|m) a"), "$1$2a"], [re("b\\.?\\s?e"), "be"]];
const RANGE = re("(\\d{1,2})(?:th)?\\s?(?:[-–]|to)\\s?(\\d{1,2})(?:th)?"), CLASS = re(`(?:class|std)[\\s-]*${NUM}(?:\\s?[-–]\\s?(\\d{1,2}))?`), NTH = re("(\\d{1,2})(?:st|nd|rd|th)?\\s?(?:class|std)");
const SEM = re(`(?:semester|sem)[\\s.-]*${NUM}`), SEM2 = re(`${NUM}\\s?(?:semester|sem)`), YEAR = re("(?:(1|2|3|4)(?:st|nd|rd|th)|(first|second|third|fourth))\\s?year"), PAPER = re(`paper[\\s-]*${NUM}`);
const UNIT = re(`(mj|mn|major|minor|cc|core|ge|dse|sec|aec|vac|mdc|idc|tre|cat)[\\s–-]*${NUM}([a-d])?`);
const span = (a: string, b?: string) => { const x = +num(a), y = b ? +b : x; return y >= x && y <= 12 ? Array.from({ length: y - x + 1 }, (_, i) => `class${x + i}`).join(" ") : `class${x}`; };
const ORD: Record<string, string> = { first: "1", second: "2", third: "3", fourth: "4" };
/** One spelling for degrees, classes, semesters and paper numbers, in the catalog's names and in what is typed. */
function canon(s: string): string {
  s = s.normalize("NFC").toLowerCase().replace(/["'’‘“”`]/g, "").replace(/_/g, " ");
  for (const [r, to] of DEGREE) s = s.replace(r, to);
  return s.replace(CLASS, (_m, a, b) => ` ${span(a, b)} `).replace(NTH, (_m, a) => ` ${span(a)} `).replace(SEM, (_m, n) => ` sem${num(n)} `).replace(SEM2, (_m, n) => ` sem${num(n)} `)
    .replace(YEAR, (_m, a, b) => ` year${a || ORD[b]} `).replace(PAPER, (_m, n) => ` paper${num(n)} `)
    .replace(UNIT, (_m, k, n, l) => { const u = k === "major" ? "mj" : k === "minor" ? "mn" : k; return ` ${u}${num(n)}${l || ""} `; });
}
const split = (s: string) => s.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
/** A catalog name as search words. "MJ-12" also counts as "mj", and as mj12 when it is mj12a. */
const nameWords = (s: string) => split(canon(s)).flatMap((w) => { const u = /^(mj|mn|cc|ge|dse|sec|aec|mdc|tre|cat)(\d+)([a-d]?)$/.exec(w); return u ? (u[3] ? [w, u[1] + u[2], u[1]] : [w, u[1]]) : w === "major" ? ["mj"] : w === "minor" ? ["mn"] : w.length > 1 && ROMAN[w] ? [ROMAN[w]] : [w]; });

// how a word sounds, roughly: consonants only, with the letters students mix up made one ("science", "saince", "sainec")
const sound = (w: string) => { const f = w.replace(/ph/g, "f").replace(/ch/g, "j").replace(/[ckqzx]/g, "s").replace(/w/g, "v").replace(/h/g, ""); return (/^[aeiouy]/.test(f) ? "a" : "") + f.replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1"); };
/** Letters to change, add, drop or swap to get from a to b (stops counting past max). */
function slips(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) { const d = a[i - 1] === b[j - 1] ? 0 : 1;
    c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + d); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1); }
    p2 = p; p = c; }
  return p[b.length];
}

// ---- the index: which boards, courses, subjects and sessions have each word (not one entry per list: 20,000 lists share
// 41 boards, 300 courses and 13,000 subjects, so it is built in a moment on a phone)
const KINDS = ["own", "program", "subject", "session", "loose"] as const; type Kind = (typeof KINDS)[number];
const FIT: Record<Kind, number> = { own: 1, subject: 1, program: 0.9, session: 0.8, loose: 0.5 };
type Post = Record<Kind, number[]> & { n: number }; // entries having the word, and how many papers those hold
export type Index = { gs: Group[]; at: Int32Array; words: Map<string, Post>; sorted: string[]; sounds: Map<string, string[]>; size: number[][]; papers: number[][]; bodies: { short: string; own: string[] }[] };
export function makeIndex(gs: Group[]): Index {
  const words = new Map<string, Post>(), seen: Record<string, Map<string, number>> = { body: new Map(), program: new Map(), subject: new Map(), session: new Map() }, size: number[][] = [[], []], bodies: Index["bodies"] = [];
  const at = new Int32Array(gs.length * 4); const lists: Partial<Record<Kind, string[]>>[][] = [[], [], [], []], papers: number[][] = [[], [], [], []];
  const id = (k: string, col: number, key: string, make: () => Partial<Record<Kind, string[]>>) => { let i = seen[k].get(key); if (i === undefined) { i = seen[k].size; seen[k].set(key, i); lists[col].push(make()); papers[col].push(0); } return i; };
  gs.forEach((g, i) => {
    const row = [
      id("body", 0, g.body_id, () => { const b = boardNames(g.body, g.body_short, g.category_id); b.own.push(...split(g.body_hi || "").filter((w) => !isFiller(w))); bodies.push({ short: g.body_short, own: b.own }); return b; }),
      id("program", 1, g.program_id, () => { const p = nameWords(`${g.program} ${g.program_hi || ""}`); size[0].push(p.length || 1); return { program: /fyugp/i.test(g.program) ? [...p, "ba", "bsc", "bcom", "nep", "hons", "honours"] : p }; }),
      id("subject", 2, g.subject_id, () => { const s = nameWords(`${g.subject} ${g.subject_hi || ""}`); size[1].push(new Set(s.filter((w) => !isFiller(w))).size || 1); return { subject: [...s, ...nameWords(g.extra)] }; }),
      id("session", 3, g.variant, () => ({ session: nameWords(g.variant.replace(/^main exam/i, "")) })),
    ];
    row.forEach((x, c) => { at[i * 4 + c] = x; papers[c][x] += g.n; });
  });
  lists.forEach((l, c) => l.forEach((o, i) => { for (const k of Object.keys(o) as Kind[]) for (const w of new Set(o[k])) {
    let p = words.get(w); if (!p) words.set(w, (p = { own: [], program: [], subject: [], session: [], loose: [], n: 0 })); p[k].push(i); p.n += papers[c][i]; } }));
  const sorted = [...words.keys()].sort(), sounds = new Map<string, string[]>();
  for (const w of sorted) if (w.length > 3 && !/\d/.test(w)) { const s = sound(w); const l = sounds.get(s); if (l) l.push(w); else sounds.set(s, [w]); }
  return { gs, at, words, sorted, sounds, size, papers, bodies };
}

type Hit = { word: string; fit: number };
function starting(ix: Index, w: string): string[] {
  let lo = 0, hi = ix.sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ix.sorted[m] < w) lo = m + 1; else hi = m; }
  const out: string[] = []; for (; lo < ix.sorted.length && ix.sorted[lo].startsWith(w); lo++) if (ix.sorted[lo] !== w) out.push(ix.sorted[lo]); return out;
}
/** The catalog's words for a typed one: itself, and what it is the start of ("chem"). */
function known(ix: Index, w: string): Hit[] {
  const own: Hit[] = ix.words.has(w) ? [{ word: w, fit: 1 }] : []; if (/\d/.test(w)) return own;
  return w.length > 3 || (w.length > 1 && !own.length) ? [...own, ...starting(ix, w).map((x) => ({ word: x, fit: 0.7 + (0.25 * w.length) / x.length }))] : own;
}
/** The word that was probably meant: closest in letters or sound, the one with more papers when two are as close. */
function meant(ix: Index, w: string): string | null {
  if (w.length < 3 || /[^a-z]/.test(w) || KNOWN_EXAMS.has(w)) return null;
  const max = w.length < 7 ? 1 : w.length < 9 ? 2 : 3, s = sound(w); let best: string | null = null, low = 1.35;
  const same = new Set(s.length > 1 ? ix.sounds.get(s) : []);
  const pool = new Set([...ix.sorted.filter((x) => x[0] === w[0] && Math.abs(x.length - w.length) <= max && !/\d/.test(x)), ...same]);
  for (const rare of [false, true]) { if (best) break; for (const x of pool) { // rare words only when no common one is close
    const p = ix.words.get(x)!, own = p.own.length > 0; if (x === w || (!own && p.n < 20) !== rare || x.length < 3 || isFiller(x) || (x.length < 5 && !own && p.n < 100) || (w.length === 3 && !own)) continue;
    const near = same.has(x), far = near && w.length > 5 ? max + 2 : max, d = slips(w, x, far); if (d > far) continue;
    const cost = d - (near ? 2 : -0.4) - 0.55 * Math.log10(1 + p.n) - (own ? 0.6 : 0) + (x.length < 5 && !own ? 0.8 : 0);
    if (cost < low) { low = cost; best = x; }
  } }
  return best;
}

// ---- reading a search
type Term = { say: string; hits: Hit[]; w: number }; // say: how to name it to the student
export type Read = { terms: Term[]; unknown: string[]; years?: [number, number]; fixed: [string, string][] };
const isYear = (n: number) => n >= 1980 && n <= 2039;
const say = (w: string) => w.replace(/^sem(\d+)$/, "semester $1").replace(/^(class|paper|year)(\d+)$/, "$1 $2").replace(/^(mj|mn|cc|ge|dse|sec)(\d+\w?)$/, (_m, a, b) => `${a.toUpperCase()}-${b}`).replace(/^mj$/, "major").replace(/^mn$/, "minor");
// small slips in the words that carry a number ("samester 5", "calss 10"), before the number is joined on
const FRAME: Record<string, string> = { smstr: "semester", sls: "class", mjr: "major", mnr: "minor", pr: "paper" };
export function readSearch(ix: Index, q: string): Read {
  let s = phrases(` ${q} `).toLowerCase().replace(/["'’‘“”`]/g, "").replace(/_/g, " ").replace(/(\d)\s*(?:वीं|वी|वां|vin?|wi|va|ve)(?![\p{L}\p{M}])/gu, "$1th"), years: Read["years"];
  const fixed: Read["fixed"] = [], unknown: string[] = [];
  // years: "2023", "2022-26" (a batch), "2019 to 2026"
  s = s.replace(/(?<!\d)((?:19|20)\d\d)\s*(?:[-–/_]|to|se)?\s*((?:(?:19|20)\d\d)|\d\d)(?!\d)/g, (m, a: string, b: string) => { const y = +a, z = b.length === 2 ? +(a.slice(0, 2) + b) : +b; if (!isYear(y) || !isYear(z) || z < y || z - y > 30) return m; years = [y, z]; return " "; });
  s = s.replace(/(?<!\d)((?:19|20)\d\d)(?!\d)/g, (m, a: string) => { if (!isYear(+a)) return m; years = years ? [Math.min(years[0], +a), Math.max(years[1], +a)] : [+a, +a]; return " "; });
  s = s.replace(/[\p{L}\p{M}]+/gu, (w) => (!ix.words.has(w) && /^[a-z]{3,10}$/.test(w) && FRAME[sound(w)] && slips(w, FRAME[sound(w)], 4) < (w.length < 5 ? 2 : 4) ? FRAME[sound(w)] : w))
    .replace(/(?<![\p{L}\p{N}])(semester|sem|sam|class|mj|mn|bca|mca|bba|bsc)(\d{1,2})(?![\p{L}\p{N}])/gu, "$1 $2").replace(/\bsam (?=\d)/g, "sem ").replace(/\btri (?=\d)/g, "tre ").replace(/\bpapers? (?=1[0-2]\b)/g, " ").replace(/(\d)\s?(st|nd|rd|th)(?=[a-z])/g, "$1$2 ");
  s = canon(s.replace(/(?<![\p{L}\p{N}])(?:\p{L}[. ]){2,}\p{L}(?![\p{L}\p{M}\p{N}])/gu, (m) => (ix.words.has(m.replace(/[. ]/g, "")) ? m.replace(/[. ]/g, "") : m))); // "b.t.u"
  s = s.replace(RANGE, (m, a, b) => (+a >= 5 && +b > +a && +b <= 12 ? ` ${span(a, b)} ` : m)); // "9-10", "11to12"
  let ws = split(s).flatMap((w) => { const m = w === "major" ? "mj" : w === "minor" || w === "min" ? "mn" : wordFor(w); return m === undefined || /^\d/.test(m) ? [m || w] : m ? split(canon(m.replace(/\|/g, "\u0001"))).length > 1 || m.includes("|") ? (m.includes("|") ? [m] : split(canon(m))) : [canon(m)] : []; });
  ws = ws.filter((w) => !isFiller(w) || ix.words.get(w)?.own.length);
  const framed = ws.some((w) => /^(class|sem)\d/.test(w)), terms: Term[] = [];
  const add = (word: string, hits: Hit[]) => {
    if (!hits.length) { if (word.length > 1 && !/^(mj|mn)$/.test(word)) unknown.push(say(word)); return; }
    const has = (k: Kind) => hits.some((h) => ix.words.get(h.word)![k].length);
    const w = has("own") ? 6 : /^class\d/.test(word) ? 3.2 : /^\d{1,3}$/.test(word) ? 0.6 : /^\d{4,}$|^[a-z]{2,5}\d{3,}$/.test(word) ? 4 : /^(mj|mn)$/.test(word) ? 0.8 : /^(b|m)(a|sc|com|ed|tech|ca|ba|pharm|lib|phil)$|^(ug|pg|nep|phd|diploma|deled)$/.test(word) ? 2.4 : /^(sem|year|paper|mj|mn|cc|ge|dse|sec|aec|mdc|vac|idc|tre)\d*[a-d]?$/.test(word) ? 2 : has("subject") ? 3 : has("program") ? 2.5 : has("session") ? 1 : 0.6;
    if (!terms.some((t) => t.say === say(word))) terms.push({ say: say(word), hits, w });
  };
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (w.includes("|")) { add(w.split("|")[0], w.split("|").flatMap((x, k) => known(ix, x).map((h) => ({ ...h, fit: h.fit * (k && w[0] !== "p" ? 0.8 : 1) })))); continue; }
    // a code typed in two ("cse 1022")
    if (w.length > 2 && ws[i + 1] && /\d{3}/.test(ws[i + 1]) && ix.words.has(w + ws[i + 1])) { add(w + ws[i + 1], known(ix, w + ws[i + 1])); i++; continue; }
    if (/^\d+$/.test(w)) { // a bare number: a class ("jac 12"), else a semester, paper or set number
      const n = String(+w), as = (framed ? [] : +n >= 9 && +n <= 12 ? [`class${n}`] : []).filter((x) => ix.words.has(x));
      if (as.length) add(as[0], known(ix, as[0])); else add(w, [w, `sem${n}`, `paper${n}`].filter((x) => ix.words.has(x)).map((x, k) => ({ word: x, fit: k ? 0.8 : 1 }))); continue; }
    if (KNOWN_EXAMS.has(w) && !ix.words.get(w)?.own.length) { unknown.push(w); continue; }
    if (w.length < 2 && ws.length < 2) continue;
    const has = known(ix, w);
    if (has.length) { // the start of some long word, but one slip from a board's name ("kanu" → Sido Kanhu); or a slip the catalog has too ("gujrati")
      const rare = has[0].fit === 1 && w.length > 4 && ix.words.get(w)!.n < 20, m = (has[0].fit < 1 || rare) && !has.some((h) => ix.words.get(h.word)!.own.length) ? meant(ix, w) : null;
      if (m && (ix.words.get(m)!.own.length || (rare && sound(m) === sound(w)))) has.push({ word: m, fit: 0.9 });
      add(w, has); continue; }
    // two words stuck together ("jacmath", "skmupolitical", "12physics")
    const cut = Array.from({ length: Math.max(0, w.length - 3) }, (_, k) => k + 2).map((k) => [w.slice(0, k), w.slice(k)]).find(([a, b]) => ix.words.has(a) && (ix.words.get(a)!.own.length || a.length > 3 || /^\d+$/.test(a)) && b.length > 2 && known(ix, wordFor(b) || b).length);
    if (cut) { ws.splice(i + 1, 0, ...cut.map((x) => wordFor(x) || x)); continue; }
    const m = meant(ix, w); if (m) { fixed.push([w, m]); add(m, known(ix, wordFor(m) || m).map((h) => ({ ...h, fit: h.fit * 0.95 }))); continue; }
    if (w.length > 2) unknown.push(say(w));
  }
  return { terms, unknown, years, fixed };
}

export type Found = { hits: { g: Group; score: number }[]; years?: [number, number]; missed: string[]; fixed: [string, string][] };
export const inYears = (g: Group, y: [number, number]) => { let n = 0; for (const k in g.byYear) if (+k >= y[0] && +k <= y[1]) n += g.byYear[k]; return n; };
/** The lists for a search, best first. `missed`: the words none of them has (they are then the closest, not a match). */
export function find(ix: Index, q: string): Found {
  const r = readSearch(ix, q), { fixed } = r, none = { hits: [], missed: [...r.unknown, ...r.terms.map((t) => t.say)], fixed };
  if (!r.terms.length && !r.years) return none;
  const run = (terms: Term[]) => {
    // per word and kind: how well each board / course / subject / session fits it
    const fits = terms.map((t) => { const f = [0, 1, 2, 3].map(() => new Map<number, number>()); for (const h of t.hits) { const p = ix.words.get(h.word)!;
      KINDS.forEach((k) => { const m = f[k === "own" || k === "loose" ? 0 : k === "program" ? 1 : k === "subject" ? 2 : 3], v = h.fit * FIT[k]; for (const e of p[k]) if ((m.get(e) || 0) < v) m.set(e, v); }); } return f; });
    let top = 0; const rows: { g: Group; c: number; score: number; mask: number }[] = [];
    ix.gs.forEach((g, i) => {
      let c = 0, score = 0, sub = 0, prog = 0, mask = 0;
      for (let t = 0; t < terms.length; t++) { let v = 0; for (let k = 0; k < 4; k++) { const x = fits[t][k].get(ix.at[i * 4 + k]); if (x) { if (k === 2) sub += x; else if (k === 1) prog += x; if (x > v) v = x; } } if (v) { c += terms[t].w; score += terms[t].w * v; mask |= 1 << t; } }
      if (r.years && inYears(g, r.years)) { c += 1; mask |= 1 << 30; }
      if (c < top - 0.01 || c < 0.5) return; if (c > top) top = c;
      rows.push({ g, c, mask, score: score + 1.5 * Math.min(1, sub / ix.size[1][ix.at[i * 4 + 2]]) + 0.5 * Math.min(1, prog / ix.size[0][ix.at[i * 4 + 1]]) + 0.2 * Math.log10(1 + ix.papers[2][ix.at[i * 4 + 2]]) + 0.15 * Math.log10(1 + ix.papers[1][ix.at[i * 4 + 1]]) + 0.02 * Math.log10(1 + g.n) });
    });
    let keep = rows.filter((x) => x.c > top - 0.01);
    // none has every word, and as many papers have one half as the other ("cse 1022": 1,489 computer papers, one numbered
    // 1022): only the best one's kind stays, and the words it lacks are named
    const every = (1 << terms.length) - 1; if (keep.length && !keep.some((x) => (x.mask & every) === every)) { const best = keep.reduce((a, x) => (x.score > a.score ? x : a)).mask; keep = keep.filter((x) => x.mask === best); }
    return { top, keep, mask: keep.reduce((a, x) => a | x.mask, 0) };
  };
  let terms = r.terms, got = run(terms);
  // a subject that isn't there under its own name: try what else it may be under
  const swap = terms.map((t, i) => (!(got.mask & (1 << i)) && INSTEAD[t.say] ? { ...t, hits: INSTEAD[t.say].split("|").flatMap((w) => known(ix, w)) } : t));
  if (swap.some((t, i) => t !== terms[i])) { const g2 = run(swap); if (g2.top > got.top) { got = g2; terms = swap; } }
  const all = terms.reduce((a, t) => a + t.w, 0) + r.unknown.length * 2 + (r.years ? 1 : 0);
  const left = terms.filter((t, i) => !(got.mask & (1 << i)));
  const board = terms.some((t, i) => t.w === 6 && got.mask & (1 << i));
  if (!got.keep.length || got.top < all * (board ? 0.4 : 0.48)) return none;
  // "vivekananda global university": a university we don't have, not papers with "global" in their name
  if (!board && r.unknown.length && terms.some((t) => /^(university|college)$/.test(t.say))) return none;
  const yearIn = r.years && got.mask & (1 << 30), missed = [...r.unknown, ...left.filter((t) => t.w >= 1).map((t) => t.say), ...(r.years && !yearIn ? [r.years[0] === r.years[1] ? String(r.years[0]) : `${r.years[0]}–${r.years[1]}`] : [])];
  return { hits: got.keep.map(({ g, score }) => ({ g, score })).sort((a, b) => b.score - a.score), years: yearIn ? r.years : undefined, missed, fixed };
}

/** The subjects behind a list of searches, most asked first. One search counts five times at most, so nobody repeating
 *  theirs (or a health check) decides the answer. */
export function askedFor(ix: Index, searches: { q: string; n: number }[]): string[] {
  const m = new Map<string, number>();
  for (const { q, n } of searches) {
    if (!readSearch(ix, q).terms.some((t) => t.w === 6 || t.w === 3)) continue; // "semester 1" names no board or subject
    const r = find(ix, q), g = r.missed.length ? undefined : r.hits[0]?.g; if (g) m.set(g.subject_id, (m.get(g.subject_id) || 0) + Math.min(n, 5)); }
  return [...m].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** A search that found nothing, turned into the "Request a paper" form's fields: "chemistry jac 12 2019" →
 *  board JAC, course Class 12, subject Chemistry, year 2019 (board names from the catalog; what's left is the subject). */
export function requestFromSearch(q: string, facets: Pick<Facet, "body" | "body_short">[]): { body: string; course: string; subject: string; year: string } {
  // the words as typed (the admin reads them), minus small talk and the board, class and year found in them
  const year = /(?<!\d)(?:19[89]\d|20\d\d)(?!\d)/.exec(q)?.[0]; let ws = q.toLowerCase().replace(/["'’‘“”`]/g, "").split(/\s+/).filter((w) => w && w !== year && (!isFiller(w) || /^(of|and|the|in|for|class)$/.test(w)));
  let body = "";
  // the longest board name whose words appear together in the search ("jee main" before "jee")
  const names = [...new Set(facets.flatMap((f) => [f.body_short, f.body]).filter(Boolean))].sort((a, b) => b.split(" ").length - a.split(" ").length);
  for (const n of names) {
    const nw = n.toLowerCase().split(/\s+/); const at = ws.findIndex((_, i) => nw.every((w, k) => ws[i + k] === w));
    if (at >= 0) { body = n; ws = [...ws.slice(0, at), ...ws.slice(at + nw.length)]; break; }
  }
  // or by a nickname or its initials ("btu")
  if (!body) for (const f of new Map(facets.map((x) => [x.body, x])).values()) { const own = boardNames(f.body, f.body_short, "").own, w = ws.find((x) => own.includes(x)); if (w) { body = f.body_short || f.body; ws = ws.filter((x) => x !== w && x !== "board" && x !== "university"); break; } }
  if (!body) { const w = ws.find((x) => KNOWN_EXAMS.has(x)); if (w) { body = w.toUpperCase(); ws = ws.filter((x) => x !== w); } } // an exam we know of but have no papers for ("ssc cgl")
  const cls = ws.map((w) => w.replace(/(st|nd|rd|th)$/, "")).find((w) => /^(?:[1-9]|1[0-2])$/.test(w));
  if (cls) ws = ws.filter((w) => w.replace(/(st|nd|rd|th)$/, "") !== cls && !/^(class|कक्षा)$/.test(w));
  const subject = ws.map((w, i) => (i && /^(of|and|the|in|for)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(" ");
  return { body, course: cls ? `Class ${cls}` : "", subject, year: year || "" };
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
