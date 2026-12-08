import * as cheerio from "cheerio";
// Finding a university's own question-paper page from its home page (scripts/find-sources.ts). Pure: tested on its own.

/** Files on a paper page that are not papers: answer keys, syllabi, notices and the like. */
export const EXCLUDE = "(answer[ _-]?key|_AK\\.pdf|ans\\.pdf|final[ _-]?keys?|syllabus|scheme|brochure|poster|notice|circular|date[ _-]?sheet|time[ _-]?table|result|admit|prospectus|mock)";
const NOT_PAPER = new RegExp(EXCLUDE, "i");
/** How a link to a question-paper page is worded ("Previous Year Question Papers", "Old Papers", "Question Bank", "PYQ"). */
const QP = /question[\s_-]*(paper|bank)|previous[\s_-]*years?[\s_-]*(question|paper)|old[\s_-]*(question|papers?)|past[\s_-]*papers?|\bpyqs?\b/i;
const PDF = /\.pdf(\?.*)?$/i;
const dec = (u: string) => { try { return decodeURIComponent(u); } catch { return u; } };

const host = (u: string) => new URL(u).hostname.replace(/^www\./, "").toLowerCase();
/** Same university: its own address or a part of it (exam.nbu.ac.in for nbu.ac.in). */
export const sameSite = (u: string, base: string) => { const h = host(u), b = host(base); return h === b || h.endsWith(`.${b}`) || b.endsWith(`.${h}`); };

function anchors(html: string, pageUrl: string) {
  const $ = cheerio.load(html); const out: { url: string; text: string }[] = [];
  $("a[href]").each((_, a) => {
    try { const url = new URL($(a).attr("href")!.trim(), pageUrl); if (/^https?:$/.test(url.protocol)) { url.hash = ""; out.push({ url: url.href, text: $(a).text().replace(/\s+/g, " ").trim() }); } } catch { /* bad address */ }
  });
  return out;
}

/** Pages on the same site that a link names as question papers (not PDFs themselves), at most `max`. */
export function paperPages(html: string, pageUrl: string, base: string, max = 6) {
  const seen = new Set<string>();
  for (const a of anchors(html, pageUrl)) {
    if (seen.size >= max) break;
    if (PDF.test(a.url) || !sameSite(a.url, base) || NOT_PAPER.test(a.text)) continue;
    if (QP.test(a.text) || QP.test(dec(a.url))) seen.add(a.url);
  }
  return [...seen];
}

/** Pages where a university usually keeps the paper link when its home page doesn't ("Examinations", "Students", "Downloads"). */
const HUB = /\bexam(ination)?s?\b|controller[\s_-]*of[\s_-]*exam|\bcoe\b|\bstudents?\b|downloads?\b|e-?resources|library/i;
export function hubPages(html: string, pageUrl: string, base: string, max = 4) {
  const seen = new Set<string>();
  for (const a of anchors(html, pageUrl)) {
    if (seen.size >= max) break;
    if (!PDF.test(a.url) && sameSite(a.url, base) && !NOT_PAPER.test(a.text) && a.text.length < 40 && HUB.test(a.text)) seen.add(a.url);
  }
  return [...seen];
}

/** The PDFs on a page that may be papers (anything named as an answer key, syllabus, notice… left out). */
export function paperPdfs(html: string, pageUrl: string) {
  const out = new Set<string>();
  for (const a of anchors(html, pageUrl)) if (PDF.test(a.url) && !NOT_PAPER.test(`${a.text} ${dec(a.url)}`)) out.add(a.url);
  return [...out];
}
