// Is this the same question paper? Two copies of one paper carry the same printed questions, whatever they're named
// ("Maths" / "Mathematics"), however they were scanned or typed. A paper's text becomes a set of 5-word pieces; the
// share of pieces two papers have in common (0–1) says how much of their wording is the same. MinHash makes a short
// signature from the set so 11,000 papers can be paired up quickly (lsh), and only likely pairs are compared exactly.
// Used by scripts/dupes.ts (the whole catalogue) and the upload route (a new paper against its university's papers).

/** The printed words of a typed-out paper (its stored JSON): question, title and note text, no field names. */
export const textOf = (json: string) => [...json.matchAll(/"(?:text|title|note)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\n/g, " ")).join(" ");
/** Lowercase words only: numbering, punctuation, marks and spacing differ between copies, the wording doesn't. */
export function words(text: string): string[] {
  return text.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").split(" ")
    .filter((w) => w.length > 1 && !/^\d{1,2}$/.test(w)); // question numbers and marks are noise
}
const h32 = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/** The paper's 5-word pieces (hashed). Fewer than ~40 means too little text to judge. */
export function pieces(text: string): Set<number> {
  const w = words(text); const out = new Set<number>();
  for (let i = 0; i + 5 <= w.length; i++) out.add(h32(w.slice(i, i + 5).join(" ")));
  return out;
}
/** Share of pieces in common, by the smaller paper (a paper that's a part of another still counts as the same). */
export function overlap(a: Set<number>, b: Set<number>): number {
  if (!a.size || !b.size) return 0;
  const [s, l] = a.size < b.size ? [a, b] : [b, a]; let n = 0;
  for (const x of s) if (l.has(x)) n++;
  // judged by the smaller, but two very different sizes are not one paper (a 2-page extract of a 20-page paper)
  return (n / s.size) * Math.min(1, (s.size / l.size) * 1.6);
}

const K = 64, SEEDS = Array.from({ length: K }, (_, i) => (Math.imul(i + 1, 0x9e3779b1) >>> 0) || 1);
/** A 64-number signature of the pieces: papers with much text in common share many of these numbers. */
export function signature(p: Set<number>): Uint32Array {
  const sig = new Uint32Array(K).fill(0xffffffff);
  for (const x of p) for (let i = 0; i < K; i++) { const v = (Math.imul(x ^ SEEDS[i], 0x85ebca6b) ^ (x >>> 13)) >>> 0; if (v < sig[i]) sig[i] = v; }
  return sig;
}
/** Likely pairs among many papers (16 bands of 4): only these get compared exactly. */
export function lsh(items: { id: string; sig: Uint32Array }[]): [string, string][] {
  const out = new Set<string>();
  for (let b = 0; b < 16; b++) {
    const buckets = new Map<string, string[]>();
    for (const it of items) { const k = `${b}:${it.sig[b * 4]}-${it.sig[b * 4 + 1]}-${it.sig[b * 4 + 2]}-${it.sig[b * 4 + 3]}`; const l = buckets.get(k); if (l) l.push(it.id); else buckets.set(k, [it.id]); }
    for (const l of buckets.values()) if (l.length > 1 && l.length < 60) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) out.add(l[i] < l[j] ? `${l[i]}|${l[j]}` : `${l[j]}|${l[i]}`);
  }
  return [...out].map((k) => k.split("|") as [string, string]);
}

export type Side = { id: string; body_id: string; subject_id?: string; year: number; variant: string; language: string; pieces: number };
/** What to do with two papers whose wording overlaps by `score`:
 *  "same" — one paper twice: merge on its own (same university/board, year, set and language, and nearly all the
 *           wording the same);
 *  "check" — probably the same, an admin decides (nearly the same wording under another year, course or name; or the
 *           same subject and exam, a little less alike);
 *  null — different papers. Two sets (30/1/1 and 30/1/2) share most questions on purpose, and two subjects of one exam
 *         share a page of instructions: of 1,103 pairs waiting in January 2027, 982 were only that. */
export function verdict(a: Side, b: Side, score: number): "same" | "check" | null {
  if (Math.min(a.pieces, b.pieces) < 40 || a.language !== b.language) return null;
  const set = (v: string) => /\bset\s*([^·,]+)/i.exec(v)?.[1].trim().toLowerCase(), sa = set(a.variant), sb = set(b.variant);
  if (sa && sb && sa !== sb) return null;
  const sameExam = a.body_id === b.body_id && a.year === b.year && a.variant.toLowerCase() === b.variant.toLowerCase();
  if (score >= 0.9 && sameExam) return "same";
  if (score >= 0.9 || (score >= 0.75 && sameExam && a.subject_id === b.subject_id)) return "check";
  return null;
}
