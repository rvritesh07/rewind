// MCQ option handling shared by the parser (new papers) and the renderer (repairs papers saved earlier).
// Option labels: (a) a) a. [a] · (A) A) A. · (1)…(4) · (क)…(घ). Roman (i)(ii) are sub-parts, not options.
import type { PaperContent, Question } from "./types";

const LABEL = String.raw`(?:\(\s*([a-dA-D1-4]|[कखगघ])\s*\)|\[\s*([a-dA-D])\s*\]|(?<![\wऀ-ॿ])([a-dA-D])\s*[).](?=\s|$))`;
const MARK_RE = new RegExp(`(?:^|\\s)${LABEL}`, "g");
const idx = (l: string) => { const c = l.toLowerCase(); const i = "abcd".indexOf(c); if (i >= 0) return i; const n = "1234".indexOf(c); if (n >= 0) return n; return "कखगघ".indexOf(c); };

export type Split = { before: string; options: string[] };

// Finds a run of option markers that continues the current list (next expected label first).
// "(a) 2 (b) 4" → before "", options ["2","4"]; "Which is true? (a) x (b) y" → before "Which is true?", options ["x","y"].
export function splitOptions(line: string, have = 0): Split | null {
  const marks: Array<{ at: number; end: number; i: number }> = [];
  for (const m of line.matchAll(MARK_RE)) {
    const lab = m[1] || m[2] || m[3]; const i = idx(lab);
    if (i < 0) continue;
    const at = m.index! + (m[0].length - m[0].trimStart().length);
    marks.push({ at, end: m.index! + m[0].length, i });
  }
  // keep the longest consecutive run that starts at the expected label
  const start = marks.findIndex((m) => m.i === have);
  if (start < 0) return null;
  const run = [marks[start]];
  for (let k = start + 1; k < marks.length; k++) if (marks[k].i === run[run.length - 1].i + 1) run.push(marks[k]);
  // a lone "a." mid-sentence is not an option list; a lone marker at the start of the line is
  if (run.length === 1 && line.slice(0, run[0].at).trim() && have === 0) return null;
  const before = line.slice(0, run[0].at).trim();
  const options = run.map((m, k) => line.slice(m.end, k + 1 < run.length ? run[k + 1].at : undefined).trim());
  return { before, options };
}

// Joins a wrapped line onto text: a space for a plain wrap, a new line for sub-parts and statements.
export function joinLine(text: string, line: string): string {
  if (!text) return line;
  if (/^\(?([ivx]{1,4}|[a-h])\)\s|^(assertion|reason|statement|column|list)\b|^[A-Z]\.\s/i.test(line) || /[:;]\s*$/.test(text)) return `${text}\n${line}`;
  if (/[a-z]-$/.test(text) && /^[a-z]/.test(line)) return text.slice(0, -1) + line; // de-hyphenate
  return `${text} ${line}`;
}

// Repairs one question: options merged into one string, options left in the question text, empty option slots.
function fixQ<T extends { text: string; options?: string[] }>(q: T): T {
  let text = q.text || ""; let opts = [...(q.options || [])];
  // options typed inside the question text
  if (!opts.length) {
    const lines = text.split("\n"); const keep: string[] = [];
    for (const l of lines) { const s = splitOptions(l, opts.length); if (s && (opts.length || s.options.length >= 2 || !s.before)) { if (s.before) { if (opts.length) opts[opts.length - 1] += ` ${s.before}`; else keep.push(s.before); } opts.push(...s.options); } else if (opts.length) opts[opts.length - 1] += ` ${l}`; else keep.push(l); }
    if (opts.length >= 2) text = keep.join("\n"); else opts = [];
  }
  // one option string holding several: "2 (b) 4"
  const flat: string[] = [];
  for (const o of opts) { const s = splitOptions(o, flat.length + 1); if (s && s.options.length) { flat.push(s.before, ...s.options); } else flat.push(o); }
  opts = flat.map((o) => o.replace(/\s+/g, " ").trim());
  // tidy plain wraps inside the text
  text = text.split("\n").reduce((acc, l) => joinLine(acc, l.trim()), "").trim();
  return { ...q, text, ...(opts.length ? { options: opts } : {}) };
}

export function tidyContent(c: PaperContent): PaperContent {
  if (c.by === "ai") return c; // already structured
  return { ...c, sections: c.sections.map((s) => ({ ...s, questions: s.questions.map((q: Question) => ({ ...fixQ(q), ...(q.parts ? { parts: q.parts.map(fixQ) } : {}), ...(q.alt ? { alt: fixQ(q.alt) } : {}) })) })) };
}

// Columns for an option block: short options sit four to a row, medium two, long one per row.
export function optionCols(opts: string[]): 1 | 2 | 4 {
  const max = Math.max(...opts.map((o) => o.length));
  return max <= 13 && opts.length === 4 ? 4 : max <= 34 ? 2 : 1;
}
