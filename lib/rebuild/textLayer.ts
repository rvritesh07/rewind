// What to do with the text a typed PDF carries inside it (Cloudflare's toMarkdown in workers/data/src/readpdf.ts):
//   "retype" — reads well (score ≥ 70, 3+ questions): the typed-out version, like the other readers' good reads;
//   "below"  — readable, questions found, a little rough (score ≥ 55): the PDF stays in front and the questions are
//              listed as text below it (content.show = "original");
//   "text"   — readable but no clean questions: kept only as the paper's text (question search, duplicate check);
//   null     — a scan (no text inside) or unreadable text (an old Hindi font's codes, broken encodings): left for OCR.
import { mdLines } from "./markdown";
import { parsePaper } from "./parse";
import type { PaperContent } from "./types";

const ODD = /[~{}¥§¤|\\^`¡¿•■□�]/g;
/** Real words, not a legacy font's codes ("~~f.:1-mftl~tR") or a broken encoding. */
export function readable(text: string) {
  const s = text.replace(/\s+/g, ""); if (s.length < 300) return false;
  const odd = (s.match(ODD) || []).length / s.length, letters = (s.match(/\p{L}/gu) || []).length / s.length;
  return odd < 0.01 && letters > 0.6;
}
export function judgeTextLayer(md: string): { use: "retype" | "below" | "text" | null; c: PaperContent | null } {
  // Cloudflare's "Page N" headings → page breaks; its wrapper headings aren't the paper's text
  const m = md.split("\n").map((l) => { const pg = l.match(/^#{1,6}\s*Page\s+(\d+)\s*$/i); return pg ? `{${Number(pg[1]) - 1}}${"-".repeat(48)}` : /^#{1,6}\s*(Contents|Metadata)\s*$/i.test(l) || /^#\s+\S+\.pdf\s*$/i.test(l) ? "" : l; }).join("\n");
  const body = m.replace(/\{\d+\}-{10,}/g, "");
  if (!readable(body)) return { use: null, c: null };
  const { lines, pages } = mdLines(m); const c = parsePaper(lines, pages); c.by = "rules"; c.reader = "cloudflare";
  const q = c.quality!;
  if (q.garbled || q.questions < 3) return { use: "text", c };
  if (q.score >= 70) return { use: "retype", c };
  if (q.score >= 55) { c.show = "original"; return { use: "below", c }; }
  return { use: "text", c };
}
