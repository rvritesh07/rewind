// Questions of a subject, across all its papers: what the question search (Orama) and "asked more than once" lists
// are built from. Built by a GitHub job (scripts/question-index.ts) from the typed-out papers, one file per subject:
// the questions, a meaning vector for each (all-MiniLM-L6-v2 through transformers.js, 384 numbers, stored as bytes),
// and the questions that came back in another year (lib/repeats).
import type { PaperContent, Question } from "./rebuild/types";

export const DIM = 384;
/** A subject's file. papers: [id, year, session]; q: [paper index, anchor, number, text, marks]; e: vectors; again: questions asked in more than one year; rep: always empty, for pages opened before `again`. */
export type Shard = { v: 1; subject: string; built: string; papers: [string, number, string][]; q: [number, string, string, string, number | null][]; e: string; rep: number[][]; again?: Again[] };
/** A question asked in more than one year (lib/repeats): its words (h: in Hindi, when printed), and [paper index, anchor, number] of each paper that has it. */
export type Again = { t: string; h?: string; at: [number, string, string][] };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const whole = (q: Question) => clean([q.text, ...(q.parts || []).map((p) => `(${p.n}) ${p.text}`), ...(q.options || [])].filter(Boolean).join(" "));
// Exam instructions read as questions by the splitter ("Part A carries 150 marks", "Scribble pads will be provided"): the
// same every year, so without this they top every "asked again" list. English and Hindi.
const INSTRUCTION = new RegExp([
  String.raw`^(answer|attempt)\s+(any|all)\b`, String.raw`\ball\s+questions\s+(are|in\b.*\bare)\s+(compulsory|mandatory)`,
  String.raw`\b(invigilator|scribble\s+pads?|rough\s+work|answer\s+(booklet|sheet|script)|OMR|virtual\s+keyboard|admit\s+card|roll\s+number)`,
  String.raw`\b(will|shall)\s+be\s+awarded\b`, String.raw`\b(negative|partial)\s+marking\b`, String.raw`\bmarking\s+scheme\b`,
  String.raw`^(part|section)\s+[a-z0-9]+\s+(carries|contains|consists|has)\b`, String.raw`\bcarries\s+a\s+total\s+of\b`,
  String.raw`\bwill\s+appear\s+on\s+the\s+(computer|screen|monitor)`, String.raw`\b(calculators?|mobile\s+phones?|electronic\s+(devices?|gadgets?))\b.*\b(not\s+)?(allowed|permitted|prohibited)\b`,
  String.raw`\b(colour|color)\s+pencils?\b.*\bmay\s+be\s+used`, String.raw`^each\s+(mcq|msq|nat|question)\s+(has|carries)\b`,
  String.raw`^(time\s+allowed|maximum\s+marks|read\s+the\s+(following\s+)?instructions|candidates?\s+(must|should|are\s+required))`,
  String.raw`\b(question\s+booklet|bubbles?|ball[-\s]?point\s+pen|hb\s+pencil|fill\s+in\s+the\s+answers)\b`,
  String.raw`^(this\s+)?sections?\s+[a-z0-9]+(\s+(to|and)\s+[a-z0-9]+)?\s+(is|are|contains|carries|consists)\b`,
  // answer-key scraps ("19 ( A ) Section 2 BIOLOGY 2.1 ( C"): never shown, the site posts questions, not answers
  String.raw`^\d+\s*\(\s*[a-d]\s*\)|section\s*\d+\s*(biology|chemistry|mathematics|physics)\s*\d|\banswer\s*:?\s*\(\s*[a-d]\s*\)`,
  // headings that say how many to answer ("Section - B there are 5 Long Answer Type Questions. Answer any 4…"), however badly scanned
  String.raw`\b(long|short|objective)\s*-?\s*answers?\s*-?\s*t[yv][pn]e\s+quest`, String.raw`\b(for|of)\s+which\s+\d+\s+marks\s+are\b`, String.raw`\belectron\S*\s+(appliances?|machines?)\b`,
  String.raw`\bcompulsory\s+to\s+answer\b`, String.raw`\bin\s+their\s+own\s+words\s+as\s+far\b`, String.raw`\bdiagrams?\s+wherever\b`, String.raw`\bprinted\s+in\s+(english|hindi)\b`, String.raw`\bmultiple\s+choice\s+questions?\s*\(`,
  "(दीर्घ|वीर्घ|लघु)[-\\s]*उत्तरीय\\s*(\\(|प्र)", "अंक\\s+निर्धारित", "इलेक्ट्रॉनिक\\s+(उपकरण|मशीन)", "प्रत्येक\\s+प्रश्न\\s+का\\s+उत्तर", "(परीक्षण|प्रश्न|प्र्न)[-\\s]*पुस्तिका", "प्रश्नांश", "शब्दों\\s+में\\s+(दीजिए|देना)\\b",
  "सभी\\s+प्रश्न\\s+अनिवार्य", "परीक्षार्थी", "निरीक्षक", "उत्तर[-\\s]?पुस्तिका",
].join("|"), "i");
export const isInstruction = (text: string) => INSTRUCTION.test(text);
/** The questions of a typed-out paper. anchor = "<section>-<question>", the id the paper page gives each question. */
export function flatten(c: PaperContent): { anchor: string; n: string; text: string; marks: number | null }[] {
  const out: { anchor: string; n: string; text: string; marks: number | null }[] = [];
  c.sections.forEach((s, si) => s.questions.forEach((q, qi) => {
    const text = whole(q).slice(0, 600);
    if (text.length >= 20 && !isInstruction(text)) out.push({ anchor: `${si}-${qi}`, n: q.n, text, marks: q.marks ?? null });
  }));
  return out;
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
