// Questions of a subject, across all its papers: what the question search (Orama) and "asked more than once" lists
// are built from. Built by a GitHub job (scripts/question-index.ts) from the typed-out papers, one file per subject:
// the questions, a meaning vector for each (all-MiniLM-L6-v2 through transformers.js, 384 numbers, stored as bytes),
// and the groups of questions that come back in different papers.
import type { PaperContent, Question } from "./rebuild/types";

export const DIM = 384;
/** A subject's file. papers: [id, year, session]; q: [paper index, anchor, number, text, marks]; e: vectors; rep: repeated groups. */
export type Shard = { v: 1; subject: string; built: string; papers: [string, number, string][]; q: [number, string, string, string, number | null][]; e: string; rep: number[][] };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const whole = (q: Question) => clean([q.text, ...(q.parts || []).map((p) => `(${p.n}) ${p.text}`), ...(q.options || [])].filter(Boolean).join(" "));
// instructions that look like questions ("Answer any five questions") are not worth listing
const FILLER = /^(answer|attempt)\s+(any|all)\b|^all\s+questions\s+are\s+compulsory/i;

/** The questions of a typed-out paper. anchor = "<section>-<question>", the id the paper page gives each question. */
export function flatten(c: PaperContent): { anchor: string; n: string; text: string; marks: number | null }[] {
  const out: { anchor: string; n: string; text: string; marks: number | null }[] = [];
  c.sections.forEach((s, si) => s.questions.forEach((q, qi) => {
    const text = whole(q).slice(0, 600);
    if (text.length >= 20 && !FILLER.test(text)) out.push({ anchor: `${si}-${qi}`, n: q.n, text, marks: q.marks ?? null });
  }));
  return out;
}

/** Questions that come back: from at least two different papers, each close (≥ th) to the group's first question —
 *  not chained through each other, which would merge a whole topic ("socialization" with "social change"). Biggest first. */
export function repeats(vec: Float32Array, paperOf: number[], th = 0.8): number[][] {
  const dot = (i: number, j: number) => { let d = 0; const a = i * DIM, b = j * DIM; for (let k = 0; k < DIM; k++) d += vec[a + k] * vec[b + k]; return d; };
  const groups: number[][] = [];
  for (let i = 0; i < paperOf.length; i++) {
    let best = -1, bd = th;
    for (let g = 0; g < groups.length; g++) { const d = dot(i, groups[g][0]); if (d >= bd) { bd = d; best = g; } }
    if (best >= 0) groups[best].push(i); else groups.push([i]);
  }
  const papers = (g: number[]) => new Set(g.map((i) => paperOf[i])).size;
  return groups.filter((g) => papers(g) >= 2).sort((x, y) => papers(y) - papers(x) || y.length - x.length);
}

/** Vectors as bytes (−127…127) in base64, and back: a quarter of the size, and search ranks the same. */
export function packVectors(v: Float32Array): string {
  const b = new Int8Array(v.length); for (let i = 0; i < v.length; i++) b[i] = Math.max(-127, Math.min(127, Math.round(v[i] * 127)));
  let s = ""; const u = new Uint8Array(b.buffer); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unpackVectors(s: string): Float32Array {
  const bin = atob(s); const b = new Int8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = (bin.charCodeAt(i) << 24) >> 24;
  const out = new Float32Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b[i] / 127; return out;
}
