"use client";
// Reads a paper in the student's own browser.
// Text PDFs → their text layer. Scans and photos → page images for the AI reader on the server;
// if the AI reader isn't available, the same images are OCR'd here with Tesseract (free, English + Hindi).
import type { Line } from "./rebuild/extract";

type Progress = (msg: string) => void;
type OcrWorker = { recognize: (img: HTMLCanvasElement) => Promise<{ data: { lines: Array<{ text: string; bbox: { x0: number; y0: number; x1: number; y1: number }; words: Array<{ text: string; bbox: { x0: number } }> }> } }>; terminate: () => Promise<unknown> };
let workerP: Promise<OcrWorker> | null = null;
function worker(onProgress: Progress) {
  if (!workerP) workerP = (async () => {
    onProgress("Loading the scanner (first time only)…");
    const { createWorker } = await import("tesseract.js");
    return (await createWorker(["eng", "hin"], 1)) as unknown as OcrWorker;
  })().catch((e) => { workerP = null; throw e; });
  return workerP;
}

async function ocrCanvas(c: HTMLCanvasElement, page: number, onProgress: Progress): Promise<Line[]> {
  const w = await worker(onProgress);
  const { data } = await w.recognize(c);
  const out: Line[] = [];
  for (const l of data.lines || []) {
    let text = l.text.replace(/\s+/g, " ").trim(); if (!text) continue;
    const words = l.words || []; const last = words[words.length - 1];
    let rightNum: number | undefined;
    if (words.length > 1 && last && /^\(?\[?\d{1,2}\]?\)?$/.test(last.text.trim()) && last.bbox.x0 > c.width * 0.82) {
      rightNum = Number(last.text.replace(/\D/g, "")); text = text.slice(0, text.length - last.text.trim().length).trim();
    }
    out.push({ text, page, rightNum, size: l.bbox.y1 - l.bbox.y0 });
  }
  return out;
}
export async function ocrPages(pages: HTMLCanvasElement[], onProgress: Progress): Promise<Line[]> {
  const lines: Line[] = [];
  for (let i = 0; i < pages.length; i++) { onProgress(`Scanning page ${i + 1} of ${pages.length}…`); lines.push(...(await ocrCanvas(pages[i], i + 1, onProgress))); }
  return lines;
}

const MAXW = 1800, MAX_PAGES = 16;
export async function photosToPages(files: File[], o: { straighten?: boolean } = {}): Promise<HTMLCanvasElement[]> {
  const out: HTMLCanvasElement[] = [];
  for (const f of files.slice(0, MAX_PAGES)) {
    const bmp = await createImageBitmap(f, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const s = Math.min(1, MAXW / bmp.width); const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    out.push(o.straighten === false ? c : await flatten(c));
  }
  return out;
}

// A phone photo of a paper on a table: find the page's four corners and straighten it (scanic, MIT, ~100 KB, loaded
// only when photos are uploaded). Anything doubtful keeps the photo as it was: no page found, a "page" that is only a
// small part of the photo (probably a box or a heading), or one that already fills the photo (a scan).
export const keepAsIs = (quad: number, photo: number) => quad < photo * 0.3 || quad > photo * 0.92;
async function flatten(c: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  try {
    const { scanDocument } = await import("scanic");
    const r = await scanDocument(c, { mode: "extract", output: "canvas", maxProcessingDimension: 1000 });
    const k = r.corners; const o = r.output;
    if (!r.success || !k || !(o instanceof HTMLCanvasElement) || !o.width || !o.height) return c;
    const pts = [k.topLeft, k.topRight, k.bottomRight, k.bottomLeft]; // shoelace: the page's area in the photo
    const quad = Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % 4]; return a + p.x * q.y - q.x * p.y; }, 0)) / 2;
    if (keepAsIs(quad, c.width * c.height)) return c;
    if (o.width <= MAXW) return o;
    const t = document.createElement("canvas"); const s = MAXW / o.width; t.width = MAXW; t.height = Math.round(o.height * s);
    t.getContext("2d")!.drawImage(o, 0, 0, t.width, t.height); return t;
  } catch { return c; } // straightening is a bonus: never let it stop an upload
}

export async function pdfText(file: File, onProgress: Progress): Promise<{ lines: Line[]; pages: number; scanned: boolean; bytes: Uint8Array }> {
  onProgress("Reading the PDF…");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { pdfLines } = await import("./rebuild/extract");
  const r = await pdfLines(bytes.slice());
  const good = r.lines.length >= 12 * Math.min(r.pages, 2) && !/[¼½¾ÿ÷×Ö§¥Þß]{3}/.test(r.lines.slice(0, 40).map((l) => l.text).join(" "));
  return { ...r, scanned: !good, bytes };
}
/** A small picture of page one, for the preview card over Revi's box. Drawn in the browser so it appears the moment
 *  the file is picked, before anything has been uploaded or read. An image file is its own preview. */
export async function firstPagePreview(file: File, px = 240): Promise<string | null> {
  try {
    if (!(file.type === "application/pdf" || /\.pdf$/i.test(file.name))) return URL.createObjectURL(file);
    const { getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    const page = await pdf.getPage(1); const v0 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: px / v0.width });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    await (page.render({ canvasContext: ctx, viewport: vp } as never) as unknown as { promise: Promise<void> }).promise;
    return c.toDataURL("image/jpeg", 0.72);
  } catch { return null; } // no preview is fine: the card falls back to a document mark
}

export async function pdfPages(bytes: Uint8Array, onProgress: Progress): Promise<HTMLCanvasElement[]> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes.slice());
  const n = Math.min(pdf.numPages, MAX_PAGES); const out: HTMLCanvasElement[] = [];
  for (let p = 1; p <= n; p++) {
    onProgress(`Preparing page ${p} of ${n}…`);
    const page = await pdf.getPage(p); const v0 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(3, MAXW / v0.width) });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    await (page.render({ canvasContext: ctx, viewport: vp } as never) as unknown as { promise: Promise<void> }).promise;
    out.push(c);
  }
  return out;
}

// Compressed page images for the AI reader, at most ~8 MB in all (sharper pages read better; the old 3.2 MB cap was a former host's request limit).
export function pagesToJpeg(pages: HTMLCanvasElement[]): Array<{ mime: string; data: string }> {
  const enc = (w: number, q: number) => pages.map((c) => {
    const s = Math.min(1, w / c.width); const t = document.createElement("canvas"); t.width = Math.round(c.width * s); t.height = Math.round(c.height * s);
    const ctx = t.getContext("2d")!; ctx.drawImage(c, 0, 0, t.width, t.height);
    return { mime: "image/jpeg", data: t.toDataURL("image/jpeg", q).split(",")[1] };
  });
  for (const [w, q] of [[1700, 0.82], [1500, 0.78], [1280, 0.72], [1150, 0.62], [1000, 0.52], [900, 0.45]] as const) {
    const im = enc(w, q); if (im.reduce((a, x) => a + x.data.length, 0) < 8_000_000) return im;
  }
  return enc(800, 0.4);
}
