// What to do with the text a typed PDF carries inside it (Cloudflare's toMarkdown in workers/data/src/readpdf.ts):
//   "retype" — reads well (score ≥ 70, 3+ questions): the typed-out version, like the other readers' good reads;
//   "below"  — readable, questions found, a little rough (score ≥ 55): the PDF stays in front and the questions are
//              listed as text below it (content.show = "original");
//   "text"   — readable but no clean questions: kept only as the paper's text (question search, duplicate check);
//   null     — a scan (no text inside) or unreadable text (an old Hindi font's codes, broken encodings): left for OCR.
import { flatten } from "../questions";
import { looseQuestions } from "./loose";
import { mdLines } from "./markdown";
import { parsePaper } from "./parse";
import { thirdPartyMarks } from "./thirdParty";
import type { PaperContent } from "./types";

const ODD = /[~{}¥§¤|\\^`¡¿•■□�€]/g;
/** Real words, not a legacy font's codes ("~~f.:1-mftl~tR") or a broken encoding. */
export function readable(text: string) {
  const s = text.replace(/\s+/g, ""); if (s.length < 300) return false;
  const odd = (s.match(ODD) || []).length / s.length, letters = (s.match(/\p{L}/gu) || []).length / s.length;
  return odd < 0.01 && letters > 0.6;
}
/** A question worth showing as text: a real number, real words (not misread scan noise or Hindi split apart by a
 *  broken font: "परी ा ी"), not the "10.15 a.m. reading time" line. */
export function cleanQuestion(n: string, text: string) {
  if (!/^[1-9]\d{0,2}[a-z]?$/i.test(n.replace(/^Q\.?\s*/i, "")) || text.length < 25 || !/^[\p{L}"'‘“(]/u.test(text) || /^\d+\s*(a\.m|p\.m|बजे)/i.test(text)) return false;
  if (/(^|\s)[\u093E-\u094D\u0962\u0963]/.test(text) || ODD.test(text)) { ODD.lastIndex = 0; return false; }
  const t = text.split(/\s+/).filter(Boolean);
  const word = (w: string) => /^[("'‘“]?(\p{Script=Latin}[\p{Script=Latin}'’-]*|[\u0900-\u0963\u0966-\u097F]+|\d+[.)]?)[.,;:?!)'’”]*$/u.test(w) && !/\d\p{L}|\p{L}\d/u.test(w);
  return t.filter(word).length / t.length >= 0.85;
}
/** Cloudflare's "Page N" headings → page breaks; its wrapper headings aren't the paper's text. */
export const pageMarks = (md: string) => md.split("\n").map((l) => { const pg = l.match(/^#{1,6}\s*Page\s+(\d+)\s*$/i); return pg ? `{${Number(pg[1]) - 1}}${"-".repeat(48)}` : /^#{1,6}\s*(Contents|Metadata)\s*$/i.test(l) || /^#\s+\S+\.pdf\s*$/i.test(l) ? "" : l; }).join("\n");
export function judgeTextLayer(md: string): { use: "retype" | "below" | "text" | null; c: PaperContent | null } {
  const m = pageMarks(md);
  const body = m.replace(/\{\d+\}-{10,}/g, "");
  if (!readable(body)) return { use: null, c: null };
  const { lines, pages } = mdLines(m); const c = parsePaper(lines, pages); c.by = "rules"; c.reader = "cloudflare";
  const q = c.quality!;
  if (q.garbled || q.questions < 3) return { use: "text", c };
  if (q.score >= 70) return { use: "retype", c };
  if (q.score >= 55) {
    // the PDF stays in front; below it, only the questions that read cleanly
    const kept = c.sections.flatMap((x) => x.questions).filter((x) => cleanQuestion(x.n, x.text.trim()));
    if (kept.length < 3) return { use: "text", c };
    c.sections = [{ questions: kept }]; c.show = "original"; return { use: "below", c };
  }
  return { use: "text", c };
}
/** A read paper's text → its questions: the rules reader, or the looser cut (./loose) when that finds next to nothing. */
export function readText(md: string): PaperContent {
  const { lines, pages } = mdLines(pageMarks(md)); const c = parsePaper(lines, pages);
  if (c.quality!.questions < 5 || c.quality!.score < 40) { const s = looseQuestions(lines); if (flatten({ ...c, sections: s }).length > flatten(c).length) c.sections = s; }
  return c;
}
/** The questions that read cleanly, for the paper's page; none when fewer than three do, or for another site's line. */
export function textQuestions(md: string): { n: string; text: string }[] {
  const qs = flatten(readText(md)).map((q) => ({ n: q.n, text: q.text.replace(/\s*:{3,}.*$/, "").replace(/(?<=[.?!])[\s\d,+()[\]]+$/, "") }))
    .filter((q) => cleanQuestion(q.n.replace(/\s*\(.*$/, ""), q.text) && !/\broll no|carry equal marks|same medium/i.test(q.text) && !thirdPartyMarks(q.text).length);
  return qs.length >= 3 ? qs : [];
}
