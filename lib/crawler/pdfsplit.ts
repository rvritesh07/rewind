import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { r2Delete, r2Put, r2Signed, saveFigure } from "../r2";

// Official files that bundle many papers in one PDF (e.g. JAC's model question papers: every subject of a class in one
// scanned file). The admin's browser brings the whole official file into storage (browser run); here the server
//  1) draws a contact sheet of a page range, so a person can see where each paper starts, and
//  2) cuts the file into one PDF per paper by page range and files each as an official paper.
// Nothing is changed inside the pages: each part is the official pages as published.

const relayPath = (p: string) => /^r2\/auto\/relay\/[a-z0-9/_\-.]+\.pdf$/i.test(p);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "paper";

// any stored PDF may be read only for a look (Inbox thumbnails); the cutting tools stay on the browser-run folder
const storedPdf = (p: string) => /^r2\/[a-z0-9/_\-.]+\.pdf$/i.test(p) && !p.includes("..");
async function load(path: string, any = false) {
  if (!(any ? storedPdf(path) : relayPath(path))) throw new Error("file is not in the browser-run folder");
  const r = await fetch(await r2Signed(path, { expires: 300 }), { cache: "no-store" });
  if (!r.ok) throw new Error(`could not read the stored file (${r.status})`);
  return new Uint8Array(await r.arrayBuffer());
}

/** Pages from..to (1-based) as one JPEG grid: the top part of each page, numbered. */
export async function pdfSheet(path: string, o: SheetOpts = {}) { return sheetFromBytes(await load(path), o); }
type SheetOpts = { from?: number; to?: number; cols?: number; width?: number; crop?: number };
export async function sheetFromBytes(bytes: Uint8Array, o: SheetOpts = {}) {
  const mupdf = await import("mupdf"); const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const sharp = (await import("sharp")).default;
  const pages = doc.countPages();
  const from = Math.max(1, o.from || 1), to = Math.min(pages, o.to || from + 23);
  const cols = Math.min(6, Math.max(1, o.cols || 4)), w = Math.min(600, Math.max(160, o.width || 360)), crop = Math.min(1, Math.max(0.1, o.crop || 0.4));
  const tiles: Array<{ input: Buffer; left: number; top: number }> = [];
  let h = 0;
  for (let i = from; i <= to; i++) {
    const page = doc.loadPage(i - 1);
    const [x0, y0, x1, y1] = page.getBounds(); const s = w / Math.max(1, x1 - x0);
    const pix = page.toPixmap(mupdf.Matrix.scale(s, s), mupdf.ColorSpace.DeviceRGB, false, true);
    const full = await sharp(Buffer.from(pix.asPNG())).flatten({ background: "#ffffff" }).toBuffer();
    const meta = await sharp(full).metadata(); const fw = Math.min(w, meta.width || w);
    const ch = Math.min(meta.height || 40, Math.max(40, Math.round((y1 - y0) * s * crop)));
    const label = Buffer.from(`<svg width="${fw + 6}" height="28"><rect width="100%" height="100%" fill="#1f4fd1"/><text x="8" y="20" font-size="18" font-family="sans-serif" fill="#fff">page ${i}</text></svg>`);
    const tile = await sharp(full).extract({ left: 0, top: 0, width: fw, height: ch })
      .extend({ top: 28, bottom: 6, left: 3, right: 3, background: "#ffffff" }).composite([{ input: label, top: 0, left: 0 }]).png().toBuffer();
    const k = i - from; h = Math.max(h, ch + 34);
    tiles.push({ input: tile, left: (k % cols) * (w + 6), top: 0 }); // rows placed below, once the tallest tile is known
    pix.destroy?.(); page.destroy?.();
  }
  tiles.forEach((t, k) => { t.top = Math.floor(k / cols) * h; });
  const rows = Math.ceil(tiles.length / cols);
  const img = await sharp({ create: { width: cols * (w + 6), height: rows * h, channels: 3, background: "#dddddd" } }).composite(tiles).jpeg({ quality: 70 }).toBuffer();
  doc.destroy?.();
  return { pages, from, to, image: img.toString("base64") };
}

type Part = { from: number; to: number; subject_id: string; year: number; variant: string; language: string; name?: string };

/** Cut the stored official file into parts and file each as an official paper. */
export async function pdfSplit(sb: SupabaseClient, b: { path: string; sourceUrl: string; parts: Part[]; thirdParty?: boolean }) {
  if (!/^https:\/\//.test(b.sourceUrl)) throw new Error("source address missing");
  if (!Array.isArray(b.parts) || !b.parts.length || b.parts.length > 60) throw new Error("1–60 parts");
  const bytes = await load(b.path);
  const mupdf = await import("mupdf"); const d0 = mupdf.Document.openDocument(bytes, "application/pdf"); const pages = d0.countPages(); d0.destroy?.();
  const out: Array<{ name: string; pages: string; status: string; paper_id?: string; size?: number }> = [];
  const dir = b.path.replace(/^r2\//, "").replace(/\/[^/]+$/, "");
  for (const p of b.parts) {
    const name = p.name || `${p.from}-${p.to}`;
    if (!(p.from >= 1 && p.to >= p.from && p.to <= pages)) { out.push({ name, pages: `${p.from}–${p.to}`, status: "bad page range" }); continue; }
    const { data: subj } = await sb.from("subjects").select("id").eq("id", p.subject_id).maybeSingle();
    if (!subj) { out.push({ name, pages: `${p.from}–${p.to}`, status: "subject not found" }); continue; }
    const data = await partFromBytes(bytes, p.from, p.to);
    const file_path = `r2/${dir}/${slug(name)}-p${p.from}-${p.to}-${Math.random().toString(36).slice(2, 8)}.pdf`;
    await r2Put(file_path, data);
    const { data: paper, error } = await sb.from("papers").insert({ subject_id: p.subject_id, year: p.year, variant: p.variant, language: p.language, file_path, file_size: data.byteLength, source_url: b.sourceUrl, origin: b.thirdParty ? "third_party" : "official", verified: !b.thirdParty, published: true }).select("id").single();
    if (error) { await r2Delete(file_path).catch(() => {}); out.push({ name, pages: `${p.from}–${p.to}`, status: error.code === "23505" ? "already on the site" : error.message }); continue; }
    out.push({ name, pages: `${p.from}–${p.to}`, status: "published", paper_id: paper.id, size: data.byteLength });
  }
  return { pages, parts: out };
}

/** Pages from..to (1-based) of a PDF as a new PDF, the pages themselves untouched. */
export async function partFromBytes(bytes: Uint8Array, from: number, to: number) {
  const mupdf = await import("mupdf");
  const part = mupdf.Document.openDocument(bytes, "application/pdf").asPDF();
  if (!part) throw new Error("not a PDF");
  part.rearrangePages(Array.from({ length: to - from + 1 }, (_x, i) => from - 1 + i));
  const data = part.saveToBuffer("garbage=compact,compress").asUint8Array(); part.destroy?.();
  return new Uint8Array(data);
}

/** What a stored PDF carries besides its scanned pages: per page, any web links and any text naming a website (a
 *  site's watermark or footer is usually real text). Scans with no text layer come back empty — then the contact sheet
 *  is what a person checks. */
export async function pdfInfo(path: string, marks = "selfstudys|aglasem|www\\.|\\.com|\\.in\\b|https?:") {
  const bytes = await load(path);
  const mupdf = await import("mupdf"); const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const re = new RegExp(marks, "i"); const pages = doc.countPages(); const out: Array<{ page: number; chars: number; links: string[]; hits: string[] }> = [];
  for (let i = 0; i < pages; i++) {
    const pg = doc.loadPage(i);
    const text = pg.toStructuredText("preserve-whitespace").asText();
    const links = (pg.getLinks() || []).map((l: { getURI: () => string }) => l.getURI()).filter((u: string) => /^https?:|^www\./i.test(u || ""));
    const hits = text.split(/\n/).filter((l) => re.test(l)).map((l) => l.trim().slice(0, 120)).slice(0, 4);
    out.push({ page: i + 1, chars: text.replace(/\s/g, "").length, links: [...new Set(links)].slice(0, 4), hits });
    pg.destroy?.();
  }
  doc.destroy?.();
  return { pages, marked: out.filter((p) => p.links.length || p.hits.length).map((p) => p.page), textPages: out.filter((p) => p.chars > 40).length, detail: out.filter((p) => p.links.length || p.hits.length).slice(0, 12) };
}

/** The text layer of a stored PDF, page by page (typed copies carry their words as text; scans come back empty). */
export async function pdfText(path: string, from = 1, to?: number) {
  const bytes = await load(path);
  const mupdf = await import("mupdf"); const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const pages = doc.countPages(); const a = Math.max(1, from), b = Math.min(pages, to || pages);
  const out: Array<{ page: number; text: string }> = [];
  for (let i = a; i <= b; i++) { const pg = doc.loadPage(i - 1); out.push({ page: i, text: pg.toStructuredText("preserve-whitespace").asText() }); pg.destroy?.(); }
  doc.destroy?.();
  return { pages, text: out };
}

/** A small picture of a PDF's first page for lists: drawn, the white page margins cut off (so the paper's own heading
 *  shows, not empty paper), then shrunk. */
/** The first page as a small JPEG. top: keep only the top of the page, this many times the width tall (the wide
 *  previews in lists show the paper's header — board, exam, subject — not the whole page). */
export async function firstPageThumb(bytes: Uint8Array, width = 320, top?: number) {
  const mupdf = await import("mupdf"); const sharp = (await import("sharp")).default;
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const pg = doc.loadPage(0); const [x0, , x1] = pg.getBounds(); const s = (width * 2) / Math.max(1, x1 - x0);
  const pix = pg.toPixmap(mupdf.Matrix.scale(s, s), mupdf.ColorSpace.DeviceRGB, false, true);
  const png = Buffer.from(pix.asPNG()); pix.destroy?.(); pg.destroy?.(); doc.destroy?.();
  const trimmed = await sharp(png).flatten({ background: "#ffffff" }).trim({ background: "#ffffff", threshold: 24 }).toBuffer().catch(() => png);
  // sharp resizes before it extends, whatever order they're written in: so shrink the page to leave room for the
  // margin, then add the margin — the picture is exactly `width` wide and the page sits centred with white around it
  // (it used to come out 24 px too wide, and the card picture cut that off the right edge)
  const pad = top ? Math.round(width * 0.05) : 12;
  const sized = await sharp(await sharp(trimmed).flatten({ background: "#ffffff" }).resize({ width: width - 2 * pad, withoutEnlargement: false }).toBuffer())
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: "#ffffff" }).toBuffer();
  if (!top) return sharp(sized).jpeg({ quality: 72 }).toBuffer();
  const h = (await sharp(sized).metadata()).height || width;
  return sharp(sized).extract({ left: 0, top: 0, width, height: Math.min(h, Math.round(width * top)) }).jpeg({ quality: 70 }).toBuffer();
}
export async function storedThumb(path: string, width = 320) { return firstPageThumb(await load(path, true), width); }

/** One region of a stored page (box = [ymin, xmin, ymax, xmax], 0–1000), or the whole page, as a JPEG to look at closely. */
export async function pdfPage(path: string, page: number, o: { width?: number; box?: number[]; any?: boolean } = {}) {
  const bytes = await load(path, o.any);
  const mupdf = await import("mupdf"); const sharp = (await import("sharp")).default;
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const pg = doc.loadPage(Math.max(1, page) - 1); const [x0, y0, x1] = pg.getBounds();
  const w = Math.min(2400, Math.max(400, o.width || 1400)); const s = w / Math.max(1, x1 - x0);
  const pix = pg.toPixmap(mupdf.Matrix.scale(s, s), mupdf.ColorSpace.DeviceRGB, false, true);
  let img = sharp(Buffer.from(pix.asPNG())).flatten({ background: "#ffffff" });
  if (o.box && o.box.length === 4) {
    const m = await sharp(Buffer.from(pix.asPNG())).metadata(); const W = m.width || 1, H = m.height || 1;
    const [b0, b1, b2, b3] = o.box.map((v) => Math.max(0, Math.min(1000, v)));
    const left = Math.round((b1 / 1000) * W), top = Math.round((b0 / 1000) * H);
    img = img.extract({ left, top, width: Math.max(8, Math.min(W - left, Math.round(((b3 - b1) / 1000) * W))), height: Math.max(8, Math.min(H - top, Math.round(((b2 - b0) / 1000) * H))) });
  }
  const out = await img.jpeg({ quality: 82 }).toBuffer(); pix.destroy?.(); pg.destroy?.(); doc.destroy?.();
  void y0; return { image: out.toString("base64") };
}

/** Cut a diagram out of a stored page and keep it in the public figures folder, for a retyped paper to show. */
export async function pdfFigure(sb: SupabaseClient, path: string, page: number, box: number[]) {
  if (!Array.isArray(box) || box.length !== 4) throw new Error("box must be [ymin, xmin, ymax, xmax]");
  const { image } = await pdfPage(path, page, { width: 1600, box });
  const sharp = (await import("sharp")).default;
  const { data, info } = await sharp(Buffer.from(image, "base64")).trim({ background: "#ffffff", threshold: 20 }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  const p = `${new Date().getFullYear()}/${crypto.randomUUID()}.webp`;
  void sb; return { src: await saveFigure(p, data, "image/webp"), w: info.width, h: info.height };
}
