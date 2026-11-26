import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { svc } from "../aiServer";
import { savePaperFile, deletePaperFiles } from "../paperFiles";
import type { Source } from "./types";

// Combined PDFs: one file holding many question papers ("B.A. Honours 2023 — all subjects, all semesters").
// We find the page where each paper starts, cut the file into one PDF per paper, and file every part like a separate
// download — so a bundle never lands in the Inbox as one lump.
//
// Where does a new paper start?
//  • PDFs with a text layer: rules on the top of each page (free). A page that opens with the university/board name,
//    "Time … / Full Marks …", the exam and semester is a paper's first page. Then a small AI call reads each first
//    page's header (course, semester, subject, paper code, year) so the part can be named.
//  • Scanned PDFs: the top of every page is shown to a free vision model (Cloudflare) which answers the same question.
//    Long scans are checked a few dozen pages per run; the progress is kept on the crawl item and continued next run.

export type Head = { subject_only?: boolean; new_paper?: boolean; guess?: boolean; board?: string; course?: string; semester?: string; subject?: string; paper_code?: string; year?: number | null; exam?: string };
export type Part = { from: number; to: number; head: Head | null };
type Flags = Record<number, Head | false>; // page → its header (a paper starts there) or false (continues)

const MIN_PAGES = 3;       // smaller files are one paper
const SCAN_MIN_PAGES = 5;  // a scan is only checked page by page when it is this long
const START_SCORE = 5;

/** Quick look, no AI: does this PDF probably hold several papers? Text PDFs: two or more first pages of a paper;
 *  scans: long files (a single question paper is rarely this long). Used to set combined PDFs aside for the admin. */
export async function looksCombined(bytes: Uint8Array): Promise<{ yes: boolean; pages: number }> {
  const mupdf = await import("mupdf");
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const pages = doc.countPages();
  if (pages < MIN_PAGES) return { yes: false, pages };
  const texts: string[] = [];
  for (let i = 0; i < pages; i++) { const pg = doc.loadPage(i); texts.push(pageText(pg as never)); pg.destroy?.(); }
  const textPages = texts.filter((t) => t.replace(/\s/g, "").length > 150).length;
  if (textPages / pages >= 0.6) return { yes: texts.some((t, i) => i > 0 && startScore(t) >= START_SCORE), pages };
  return { yes: pages >= SCAN_LONG, pages };
}
const SCAN_LONG = 12;

/** How strongly the top of a page looks like the first page of a question paper. */
export function startScore(text: string) {
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const top = lines.slice(0, 18).join("\n"), first = lines.slice(0, 7).join("\n");
  let s = 0;
  if (/\b(full|max(imum)?|total)\.?\s*marks?\b|\bf\.\s?m\.|\bm\.\s?m\.|पूर्णांक|पूर्णाङ्क|अधिकतम\s*अंक/i.test(top)) s += 3;
  if (/\btime\s*(allowed|allotted)?\s*[:\-–]?\s*\d|\bduration\b|\b\d\s*(hours?|hrs?)\b|समय\s*[:\-–]?\s*\d/i.test(top)) s += 2;
  if (/\b(university|vishwavidyalaya|board of|council|commission|examination board)\b|विश्वविद्यालय|परिषद|बोर्ड/i.test(first)) s += 2;
  if (/\b(exam(ination)?|test)\b[^\n]{0,40}\b(19|20)\d{2}\b|\b(19|20)\d{2}\b[^\n]{0,25}\bexam/i.test(top)) s += 1;
  if (/\bsem(ester)?\b|\bsem[\s\-.]*[ivx\d]+\b|सेमेस्टर/i.test(top)) s += 1;
  if (/\b(paper|course|subject)\s*(code|no\.?|[:\-–])|\b(cc|ge|dse|sec|aecc|mj|mn|mdc|core)\s*[-–]?\s*[ivx\d]+\b/i.test(top)) s += 1;
  if (/\b(answer|attempt)\s+(any|all)\b|\binstructions?\b|candidates are required|figures in the (right[- ]hand )?margin/i.test(top)) s += 1;
  if (/^(q\.?\s*)?1\s*[.)]|^(group|section|part)\s*[-–:]?\s*(a|i|1)\b|खण्ड|खंड\s*[-–]?\s*(क|अ)/im.test(top)) s += 1;
  return s;
}

/** A best guess at the header when no AI is available: the line that names the subject or paper. */
function guessHead(text: string): Head {
  const lines = text.split(/\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 2).slice(0, 18);
  const skip = /\b(university|board|council|commission|time|marks|examination|exam\b|semester|sem\b|instructions?|roll\s*no|candidates|answer|attempt|page|group|section)\b/i;
  const subject = lines.find((l) => !skip.test(l) && /\b(paper|subject|honours|hons|core|cc|ge|dse|sec|mj|mn)\b/i.test(l) && l.length < 90) || lines.find((l) => !skip.test(l) && /[a-z]{3}/i.test(l) && !/^\d/.test(l) && l.length < 70) || "";
  const sem = /\bsem(?:ester)?[\s\-.:]*([ivx]+|\d)\b/i.exec(lines.join(" "))?.[1] || "";
  const year = Number(/\b(19|20)\d{2}\b/.exec(lines.join(" "))?.[0]) || null;
  const code = /\b((?:cc|ge|dse|sec|aecc|mj|mn|mdc|core)\s*[-–]?\s*[ivx\d]+|paper\s*[-–]?\s*[ivx\d]+)\b/i.exec(subject)?.[1] || "";
  return { new_paper: true, subject, paper_code: code.toUpperCase().replace(/\s+/g, ""), semester: sem, year, guess: true };
}

const pageText = (pg: { toStructuredText(o: string): { asText(): string } }) => pg.toStructuredText("preserve-whitespace").asText();

/** Pages → parts. Adjacent parts with the same header (a paper printed again in Hindi, a repeated cover) stay one paper. */
function toParts(flags: Flags, pages: number): Part[] {
  const starts = Object.keys(flags).map(Number).filter((p) => flags[p]).sort((a, b) => a - b);
  if (!starts.includes(1)) starts.unshift(1);
  const parts: Part[] = starts.map((p, i) => ({ from: p, to: (starts[i + 1] || pages + 1) - 1, head: (flags[p] || null) as Head | null }));
  // only headers the AI read are trusted to say "same paper again"; a guessed header never merges two parts
  const key = (h: Head | null) => (h && !h.guess ? `${h.subject || ""}|${h.paper_code || ""}|${h.semester || ""}`.toLowerCase().replace(/[^a-z0-9|]/g, "") : "");
  const out: Part[] = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    if (prev && key(prev.head) && key(prev.head) === key(p.head) && key(p.head) !== "||") prev.to = p.to; else out.push({ ...p });
  }
  return out;
}

/**
 * Looks for the papers inside a PDF. Returns done=false when a long scan needs more runs (flags so far are returned
 * to be kept and passed back in). parts.length < 2 means: one paper, file it as usual.
 */
export async function findPapers(bytes: Uint8Array, o: { deadline: number; flags?: Flags }): Promise<{ pages: number; method: "single" | "text" | "scan"; done: boolean; flags: Flags; parts: Part[] }> {
  const mupdf = await import("mupdf");
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const pages = doc.countPages();
  try {
    if (pages < MIN_PAGES) return { pages, method: "single", done: true, flags: {}, parts: [{ from: 1, to: pages, head: null }] };
    const texts: string[] = [];
    for (let i = 0; i < pages; i++) { const pg = doc.loadPage(i); texts.push(pageText(pg as never)); pg.destroy?.(); }
    const textPages = texts.filter((t) => t.replace(/\s/g, "").length > 150).length;

    if (textPages / pages >= 0.6) {
      const starts = [1, ...texts.map((t, i) => (i > 0 && startScore(t) >= START_SCORE ? i + 1 : 0)).filter(Boolean)];
      if (starts.length < 2) return { pages, method: "text", done: true, flags: {}, parts: [{ from: 1, to: pages, head: null }] };
      // name each part from its first page (AI when it answers in time, else the best guess from the text)
      const flags: Flags = {};
      const heads = await mapLimit(starts, 4, async (p) => {
        const top = texts[p - 1].split(/\n/).filter((l) => l.trim()).slice(0, 25).join("\n");
        if (Date.now() > o.deadline - 8000) return guessHead(top);
        try { const r = await withTimeout(svc<{ head: Head }>("head", { text: top }), 20_000); const g = guessHead(top), c = clean(r.head); return { ...g, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v)), new_paper: true, guess: false } as Head; }
        catch { return guessHead(top); }
      });
      starts.forEach((p, i) => { flags[p] = heads[i]; });
      return { pages, method: "text", done: true, flags, parts: toParts(flags, pages) };
    }

    // scanned: ask the vision model about the top of each page not checked yet
    if (pages < SCAN_MIN_PAGES) return { pages, method: "single", done: true, flags: {}, parts: [{ from: 1, to: pages, head: null }] };
    const flags: Flags = { ...(o.flags || {}) };
    const todo = Array.from({ length: pages }, (_x, i) => i + 1).filter((p) => !(p in flags));
    const sharp = (await import("sharp")).default;
    let i = 0;
    while (i < todo.length && Date.now() < o.deadline - 12_000) {
      const batch = todo.slice(i, i + 6); i += batch.length;
      const got = await Promise.all(batch.map(async (p) => {
        try {
          const pg = doc.loadPage(p - 1); const [x0, y0, x1, y1] = pg.getBounds(); const sc = 1000 / Math.max(1, x1 - x0);
          const pix = pg.toPixmap(mupdf.Matrix.scale(sc, sc), mupdf.ColorSpace.DeviceGray, false, true);
          const png = Buffer.from(pix.asPNG()); pix.destroy?.(); pg.destroy?.();
          const h = Math.round((y1 - y0) * sc * 0.4); // the top 40% of the page holds any header
          const jpg = (await sharp(png).extract({ left: 0, top: 0, width: Math.round((x1 - x0) * sc), height: h }).jpeg({ quality: 70 }).toBuffer()).toString("base64");
          const r = await withTimeout(svc<{ head: Head }>("head", { image: jpg }), 25_000);
          return r.head?.new_paper ? { ...clean(r.head), new_paper: true } : false;
        } catch { return null; } // not answered: try this page again next run
      }));
      batch.forEach((p, k) => { if (got[k] !== null) flags[p] = got[k] as Head | false; });
    }
    const done = Array.from({ length: pages }, (_x, k) => k + 1).every((p) => p in flags);
    if (!done) return { pages, method: "scan", done, flags, parts: [] };
    // a "new paper" with no name at all is not trusted; and if nearly every page looks like a start, the reading is off
    const sure: Flags = {}; for (const [k, v] of Object.entries(flags)) sure[Number(k)] = v && (v.subject || v.paper_code || v.course) ? v : false;
    const starts = Object.values(sure).filter(Boolean).length;
    if (pages >= 8 && starts > pages * 0.7) return { pages, method: "scan", done: true, flags, parts: [{ from: 1, to: pages, head: null }] };
    return { pages, method: "scan", done: true, flags, parts: toParts(sure, pages) };
  } finally { doc.destroy?.(); }
}

/** What a single paper's first page says about it (course, semester, subject, year) — for files whose names are codes. */
export async function firstHead(bytes: Uint8Array, deadline: number): Promise<Head | undefined> {
  if (Date.now() > deadline - 15_000) return undefined;
  try {
    const mupdf = await import("mupdf");
    const doc = mupdf.Document.openDocument(bytes, "application/pdf");
    try {
      if (!doc.countPages()) return undefined;
      const pg = doc.loadPage(0); const text = pageText(pg as never);
      if (text.replace(/\s/g, "").length > 150) {
        pg.destroy?.();
        const top = text.split(/\n/).filter((l) => l.trim()).slice(0, 25).join("\n");
        const r = await withTimeout(svc<{ head: Head }>("head", { text: top }), 15_000);
        return { ...clean(r.head), new_paper: true, guess: false } as Head;
      }
      const [x0, y0, x1, y1] = pg.getBounds(); const sc = 1000 / Math.max(1, x1 - x0);
      const pix = pg.toPixmap(mupdf.Matrix.scale(sc, sc), mupdf.ColorSpace.DeviceGray, false, true);
      const png = Buffer.from(pix.asPNG()); pix.destroy?.(); pg.destroy?.();
      const sharp = (await import("sharp")).default;
      const jpg = (await sharp(png).extract({ left: 0, top: 0, width: Math.round((x1 - x0) * sc), height: Math.round((y1 - y0) * sc * 0.4) }).jpeg({ quality: 70 }).toBuffer()).toString("base64");
      const r = await withTimeout(svc<{ head: Head }>("head", { image: jpg }), 20_000);
      return { ...clean(r.head), new_paper: true, guess: false } as Head;
    } finally { doc.destroy?.(); }
  } catch { return undefined; } // no header read: the file is filed from its name, as before
}

const clean = (h: Head): Head => {
  const s = (x: unknown) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, 120) : "");
  const y = Number(h?.year); return { board: s(h?.board), course: s(h?.course), semester: s(h?.semester), subject: s(h?.subject), paper_code: s(h?.paper_code), exam: s(h?.exam), year: y >= 1950 && y <= 2100 ? y : null };
};
async function mapLimit<T, R>(xs: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(xs.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length) { const k = i++; out[k] = await f(xs[k]); } }));
  return out;
}
const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<T>((_r, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

/** Pages from..to (1-based) as their own PDF — the official pages, unchanged. */
export async function cutPdf(bytes: Uint8Array, from: number, to: number) {
  const mupdf = await import("mupdf");
  const part = mupdf.Document.openDocument(bytes, "application/pdf").asPDF();
  if (!part) throw new Error("not a PDF");
  part.rearrangePages(Array.from({ length: to - from + 1 }, (_x, i) => from - 1 + i));
  const data = part.saveToBuffer("garbage=compact,compress").asUint8Array(); part.destroy?.();
  return new Uint8Array(data);
}

/** The name a part is filed under: "History (Honours) — CC-5", used like a link's text by the classifier. */
export function partTitle(h: Head | null) {
  if (!h) return "";
  const subj = (h.subject || "").replace(/\s*\(?\b(cc|ge|dse|sec|aecc|mj|mn|mdc|core)\s*[-–]?\s*[ivx\d]+\)?\s*/gi, " ").replace(/\s+/g, " ").replace(/[\s:–-]*\bpaper\b[\s:–-]*$/i, "").trim();
  return [subj, h.paper_code].filter(Boolean).join(" — ");
}

type Item = { id: string; source_id: string; url: string; entry: string; link_text: string | null; row_text: string | null; heading: string | null; suggested?: Record<string, unknown> | null };
/**
 * For the crawler: if this PDF holds several papers, store each part, record it as its own item (processed in this run
 * or the next), mark the original as split and return true. Returns false for an ordinary one-paper PDF.
 */
export async function splitIfBundle(sb: SupabaseClient, it: Item, s: Source, bytes: Uint8Array, body: string, deadline: number, log: (m: string) => void, storedPath?: string): Promise<boolean> {
  const prev = (it.suggested as { bundle?: { flags?: Flags } } | null)?.bundle?.flags;
  const r = await findPapers(bytes, { deadline, flags: prev });
  const upd = (patch: Record<string, unknown>) => sb.from("crawl_items").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", it.id);
  if (!r.done) {
    const checked = Object.keys(r.flags).length;
    // the next run needs this file again: a PDF that came out of a ZIP is kept in storage until the check is finished
    const keep = storedPath || await savePaperFile(sb, `auto/${body.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}/bundles/${it.id.slice(0, 8)}/whole.pdf`, bytes);
    await upd({ status: "new", reason: `Combined PDF? Checked ${checked} of ${r.pages} pages — continuing next run`, suggested: { bundle: { flags: r.flags, path: keep } } });
    log(`bundle check: ${checked}/${r.pages} pages`);
    return true;
  }
  if (r.parts.length < 2) return false;
  const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "paper";
  let made = 0;
  for (const p of r.parts) {
    const piece = await cutPdf(bytes, p.from, p.to);
    const path = await savePaperFile(sb, `auto/${slug(body)}/bundles/${it.id.slice(0, 8)}/p${p.from}-${p.to}-${slug(partTitle(p.head))}.pdf`, piece);
    const title = partTitle(p.head);
    const heading = [it.heading, p.head?.course, p.head?.semester ? `Semester ${p.head.semester}` : "", p.head?.exam].filter(Boolean).join(" · ").slice(0, 400);
    const { data, error } = await sb.from("crawl_items").upsert({ source_id: it.source_id, url: it.url, entry: `${it.entry ? `${it.entry.slice(0, 180)} · ` : ""}pages ${p.from}-${p.to}`, link_text: title || it.link_text, row_text: it.row_text, heading,
      suggested: { part: { path, size: piece.length, from: p.from, to: p.to, head: p.head } }, reason: `From a combined PDF (pages ${p.from}–${p.to})` }, { onConflict: "url,entry", ignoreDuplicates: true }).select("id").maybeSingle();
    if (error) { await deletePaperFiles(sb, [path]); throw new Error(error.message); }
    if (!data) await deletePaperFiles(sb, [path]); else made++; // already split earlier
  }
  await upd({ status: "skipped", reason: `Combined PDF: ${r.parts.length} papers found (${r.method === "scan" ? "scanned" : "text"}), each filed separately`, suggested: { bundle: { parts: r.parts.map((p) => ({ from: p.from, to: p.to, title: partTitle(p.head) })) } } });
  if (storedPath) await deletePaperFiles(sb, [storedPath]); // each part has its own copy now
  log(`combined PDF split into ${r.parts.length} papers (${made} new)`);
  return true;
}
