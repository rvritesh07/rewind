import "server-only";
// Cuts the figures the AI located out of the page images and stores them, so the retyped paper shows the real diagrams.
import type { Figure, PaperContent } from "./types";
import type { SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "figures";
let ready: Promise<void> | null = null;
function ensureBucket(sb: SupabaseClient) {
  if (!ready) ready = (async () => {
    const { data } = await sb.storage.getBucket(BUCKET);
    if (!data) await sb.storage.createBucket(BUCKET, { public: true, fileSizeLimit: 5 * 1024 * 1024, allowedMimeTypes: ["image/webp", "image/jpeg", "image/png"] });
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

// Every figure list in the paper (questions, parts, OR-alternatives and their parts).
function allFigureLists(c: PaperContent): Figure[][] {
  const out: Figure[][] = [];
  for (const s of c.sections) for (const q of s.questions) {
    if (q.figures) out.push(q.figures);
    for (const p of q.parts || []) if (p.figures) out.push(p.figures);
    if (q.alt?.figures) out.push(q.alt.figures);
    for (const p of q.alt?.parts || []) if (p.figures) out.push(p.figures);
  }
  return out;
}
export const missingFigures = (c: PaperContent | null | undefined) =>
  !!c && c.sections.some((s) => s.questions.some((q) => q.figure && !(q.figures || []).some((f) => f.src)));

export async function cropFigures(sb: SupabaseClient, c: PaperContent, images: Array<{ mime: string; data: string }>): Promise<number> {
  const lists = allFigureLists(c); if (!lists.length || !images.length) return 0;
  const sharp = (await import("sharp")).default;
  await ensureBucket(sb);
  const pages = new Map<number, { buf: Buffer; w: number; h: number }>();
  const page = async (n: number) => {
    if (!pages.has(n)) { const buf = Buffer.from(images[n - 1].data, "base64"); const m = await sharp(buf).metadata(); pages.set(n, { buf, w: m.width || 0, h: m.height || 0 }); }
    return pages.get(n)!;
  };
  let saved = 0; const year = new Date().getFullYear(); const errors: string[] = [];
  for (const list of lists) {
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i]; const n = f.page || 0;
      if (f.src) continue;
      if (n < 1 || n > images.length || !f.box) { list.splice(i, 1); continue; }
      try {
        const pg = await page(n); if (!pg.w || !pg.h) { list.splice(i, 1); continue; }
        let [y0, x0, y1, x1] = f.box.map((v) => Math.max(0, Math.min(1000, v)));
        if (y1 < y0) [y0, y1] = [y1, y0]; if (x1 < x0) [x0, x1] = [x1, x0];
        const pad = 15; // a little room so labels at the edge aren't clipped
        y0 = Math.max(0, y0 - pad); x0 = Math.max(0, x0 - pad); y1 = Math.min(1000, y1 + pad); x1 = Math.min(1000, x1 + pad);
        const left = Math.round((x0 / 1000) * pg.w), top = Math.round((y0 / 1000) * pg.h);
        const width = Math.round(((x1 - x0) / 1000) * pg.w), height = Math.round(((y1 - y0) / 1000) * pg.h);
        if (width < 24 || height < 24 || width * height > pg.w * pg.h * 0.9) { list.splice(i, 1); continue; } // too small to be real, or the whole page
        const { data, info } = await sharp(pg.buf).extract({ left, top, width: Math.min(width, pg.w - left), height: Math.min(height, pg.h - top) })
          .flatten({ background: "#ffffff" }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
        const path = `${year}/${crypto.randomUUID()}.webp`;
        const up = await sb.storage.from(BUCKET).upload(path, data, { contentType: "image/webp", upsert: false });
        if (up.error) throw new Error(up.error.message);
        list[i] = { src: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl, w: info.width, h: info.height, ...(f.caption ? { caption: f.caption } : {}) };
        saved++;
      } catch (e) { console.error("figure crop failed:", (e as Error).message); errors.push((e as Error).message); } // kept: a retry may succeed
    }
  }
  // drop empty lists so the "see the original" note only shows where a figure really couldn't be cut
  for (const s of c.sections) for (const q of s.questions) {
    if (q.figures && !q.figures.length) delete q.figures;
    for (const p of q.parts || []) if (p.figures && !p.figures.length) delete p.figures;
    if (q.alt?.figures && !q.alt.figures.length) delete q.alt.figures;
  }
  if (!saved && errors.length) throw new Error(errors[0]); // nothing saved: let the caller log why
  return saved;
}

const norm = (s: string) => s.toLowerCase().replace(/^q(uestion)?\.?\s*/i, "").replace(/[\s().\[\]:-]/g, "");
type Holder = { figure?: boolean; figures?: Figure[] };

// Does the AI think this paper has any figures at all? (Only then do we spend a look at each page.)
export const hasFigureHints = (c: PaperContent) => c.sections.some((s) => s.questions.some((q) => q.figure || q.figures?.length || q.parts?.some((p) => p.figures?.length) || q.alt?.figures?.length));

// Puts the figures found page-by-page under the questions they belong to, replacing the rough first guesses.
export function placeFigures(c: PaperContent, found: Array<{ page: number; box: number[]; question: string; caption?: string }>) {
  const qs: Array<{ key: string; h: Holder; flagged: boolean }> = [];
  for (const s of c.sections) for (const q of s.questions) {
    const flagged = !!(q.figure || q.figures?.length || q.alt?.figures?.length || q.parts?.some((p) => p.figures?.length));
    // parts that had a figure keep theirs (matched as "11i"); otherwise the question itself holds it
    for (const p of q.parts || []) if (p.figures?.length) qs.push({ key: norm(q.n) + norm(p.n), h: p, flagged: true });
    qs.push({ key: norm(q.n), h: q, flagged });
    delete q.figures; for (const p of q.parts || []) delete p.figures; if (q.alt) delete q.alt.figures;
  }
  const byKey = new Map(qs.map((x) => [x.key, x]));
  const got = new Set<Holder>();
  const sorted = [...found].sort((a, b) => a.page - b.page || a.box[0] - b.box[0]);
  const unmatched: typeof sorted = [];
  for (const f of sorted) {
    const k = norm(f.question);
    const t = (k && (byKey.get(k) || byKey.get(k.match(/^\d+/)?.[0] || "\u0000"))) || null;
    if (!t) { unmatched.push(f); continue; }
    (t.h.figures ||= []).push({ page: f.page, box: f.box, ...(f.caption ? { caption: f.caption } : {}) }); t.h.figure = true; got.add(t.h);
  }
  // figures with no readable question number go, in reading order, to flagged questions still without one
  const waiting = qs.filter((x) => x.flagged && !got.has(x.h));
  for (const f of unmatched) { const t = waiting.shift(); if (!t) break; (t.h.figures ||= []).push({ page: f.page, box: f.box, ...(f.caption ? { caption: f.caption } : {}) }); t.h.figure = true; got.add(t.h); }
}

const overlap = (a: number[], b: number[]) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const area = (a: number[]) => Math.max(1, (a[2] - a[0]) * (a[3] - a[1]));

// ---------- Figure finder without AI ----------
// On a scanned page, a drawing (graph, tree, circuit, diagram) is one big connected web of ink, while text is many small
// separate letters. So: binarise the page, find connected ink shapes, keep the big ones that aren't plain rules or boxed
// frames, then pull in the small labels around them (A, B, 7, 3…). Returns boxes as [ymin, xmin, ymax, xmax] in 0–1000.
export async function localFigures(img: { data: string }): Promise<number[][]> {
  const sharp = (await import("sharp")).default;
  const W = 500;
  const { data, info } = await sharp(Buffer.from(img.data, "base64")).greyscale().resize({ width: W }).raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height; const N = w * h;
  // ink = clearly darker than the paper (so faint watermarks, shading and show-through are ignored)
  const hist = new Array(256).fill(0); for (let i = 0; i < N; i++) hist[data[i]]++;
  let acc = 0, paper = 255; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > N * 0.5) { paper = v; break; } }
  const cut = Math.min(140, paper * 0.6);
  const ink = new Uint8Array(N); for (let i = 0; i < N; i++) ink[i] = data[i] < cut ? 1 : 0;
  const seen = new Uint8Array(N); const st: number[] = [];
  type C = { x0: number; y0: number; x1: number; y1: number; n: number; edge: number };
  const comps: C[] = [];
  for (let i = 0; i < N; i++) if (ink[i] && !seen[i]) {
    const c: C = { x0: w, y0: h, x1: 0, y1: 0, n: 0, edge: 0 }; const pts: number[] = [];
    st.push(i); seen[i] = 1;
    while (st.length) {
      const p = st.pop()!; pts.push(p); const x = p % w, y = (p / w) | 0; c.n++;
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = yy * w + xx; if (ink[q] && !seen[q]) { seen[q] = 1; st.push(q); }
      }
    }
    if (c.x1 - c.x0 > w * 0.1 || c.y1 - c.y0 > h * 0.04) for (const p of pts) { const x = p % w, y = (p / w) | 0; if (x - c.x0 < 3 || c.x1 - x < 3 || y - c.y0 < 3 || c.y1 - y < 3) c.edge++; }
    comps.push(c);
  }
  const bw = (c: C) => c.x1 - c.x0 + 1, bh = (c: C) => c.y1 - c.y0 + 1;
  const big = comps.filter((c) => bw(c) > w * 0.12 && bh(c) > h * 0.04 // a real drawing, not a letter
    && c.edge / c.n < 0.75                                                // not a box drawn around text (all ink on its border)
    && bw(c) < w * 0.97 && bh(c) < h * 0.9);                              // not the page border
  // join drawings that sit close together into one figure
  const boxes = big.map((c) => ({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }));
  for (let merged = true; merged;) {
    merged = false;
    for (let a = 0; a < boxes.length && !merged; a++) for (let b = a + 1; b < boxes.length; b++) {
      const A = boxes[a], B = boxes[b], g = w * 0.03;
      if (A.x0 - g <= B.x1 && B.x0 - g <= A.x1 && A.y0 - g <= B.y1 && B.y0 - g <= A.y1) {
        boxes[a] = { x0: Math.min(A.x0, B.x0), y0: Math.min(A.y0, B.y0), x1: Math.max(A.x1, B.x1), y1: Math.max(A.y1, B.y1) }; boxes.splice(b, 1); merged = true; break;
      }
    }
  }
  // pull in the small labels touching the drawing's surroundings
  for (const B of boxes) {
    const px = w * 0.05, py = h * 0.03, o = { ...B }; // measured from the drawing itself, so labels can't chain into nearby text
    for (const c of comps) {
      if (bw(c) > w * 0.06 || bh(c) > h * 0.03) continue;
      if (c.x1 >= o.x0 - px && c.x0 <= o.x1 + px && c.y1 >= o.y0 - py && c.y0 <= o.y1 + py) {
        B.x0 = Math.min(B.x0, c.x0); B.y0 = Math.min(B.y0, c.y0); B.x1 = Math.max(B.x1, c.x1); B.y1 = Math.max(B.y1, c.y1);
      }
    }
  }
  const res = boxes.map((B) => [B.y0 / h, B.x0 / w, (B.y1 + 1) / h, (B.x1 + 1) / w].map((v) => Math.round(v * 1000)));
  // after labels were added two figures may now overlap — keep them as one
  for (let a = 0; a < res.length; a++) for (let b = res.length - 1; b > a; b--) {
    if (overlap(res[a], res[b]) > 0.5 * Math.min(area(res[a]), area(res[b]))) { res[a] = [Math.min(res[a][0], res[b][0]), Math.min(res[a][1], res[b][1]), Math.max(res[a][2], res[b][2]), Math.max(res[a][3], res[b][3])]; res.splice(b, 1); }
  }
  return res;
}

// Combines the AI's answer (which question, roughly where) with the drawings actually found on the pages (exactly where).
export async function locateFigures(images: Array<{ data: string }>, ai: Array<{ page: number; box: number[]; question: string; caption?: string }> | null) {
  const local: number[][][] = [];
  for (const im of images) { try { local.push(await localFigures(im)); } catch { local.push([]); } }
  const used = new Set<string>(); const out: Array<{ page: number; box: number[]; question: string; caption?: string; raw?: boolean }> = [];
  for (const f of ai || []) { // snap each AI box to the drawing it overlaps most on that page
    const regs = local[f.page - 1] || []; let best = -1, bestO = 0;
    regs.forEach((r, i) => { const o = overlap(r, f.box) / Math.min(area(r), area(f.box)); if (o > bestO) { bestO = o; best = i; } });
    if (best >= 0 && bestO > 0.2) { used.add(`${f.page}:${best}`); out.push({ ...f, box: regs[best] }); }
    else out.push({ ...f, page: -f.page, raw: true }); // no drawing there: placed below
  }
  // an AI box that matched no drawing usually means it got the page or position wrong: give it the next unused drawing
  const spare: Array<{ page: number; box: number[] }> = [];
  local.forEach((regs, p) => regs.forEach((r, i) => { if (!used.has(`${p + 1}:${i}`) && !(p === 0 && r[2] < 180)) spare.push({ page: p + 1, box: r }); }));
  for (const f of out) if (f.page < 0) { const s = spare.shift(); if (s) { f.page = s.page; f.box = s.box; delete f.raw; } else f.page = -f.page; }
  // If the page-by-page AI look didn't work (or saw nothing), fall back to the drawings found on the pages, in reading
  // order; they go to the questions marked as having a figure. The top of page 1 is skipped (logos, roll-number boxes).
  if (!out.length) local.forEach((regs, p) => regs.forEach((r) => { if (!(p === 0 && r[2] < 180)) out.push({ page: p + 1, box: r, question: "" }); }));
  return out;
}

// One call for server-side papers (crawler, backfill): PDF bytes → page images → find each diagram → place it under its
// question → cut it out. The whole source PDF is never stored — only the diagrams that belong to the questions.
// useAI=false (AI quota used up) still works: drawings found on the pages go, in reading order, to the questions marked as having one.
export async function cutFiguresFromPdf(sb: SupabaseClient, c: PaperContent, bytes: Uint8Array, opts: { useAI?: boolean; budgetMs?: number } = {}): Promise<{ cut: number; log: string }> {
  const log: string[] = [];
  if (!hasFigureHints(c)) return { cut: 0, log: "no figure questions" };
  const { pdfToImages } = await import("./render");
  const images = await pdfToImages(bytes, { maxPages: 12 }); log.push(`pages:${images.length}`);
  if (!images.length) return { cut: 0, log: log.join(" · ") };
  let ai: Awaited<ReturnType<typeof import("./ai").findFigures>> = null;
  if (opts.useAI !== false) {
    try { const { findFigures } = await import("./ai"); ai = await findFigures(images, opts.budgetMs ?? 60_000); log.push(`ai:${ai === null ? "failed" : ai.length}`); }
    catch (e) { log.push(`ai error:${(e as Error).message}`); }
  } else log.push("ai:skipped");
  const all = await locateFigures(images, ai);
  // Only boxes that line up with a drawing actually found on the page are cut. An AI box on plain text (a matrix,
  // a typed table) would cut through words, so those papers go to the Inbox instead of going live with a bad crop.
  const found = all.filter((f) => !f.raw); const unsure = all.length - found.length;
  log.push(`found:${found.length}${unsure ? ` unconfirmed:${unsure}` : ""}`);
  if (found.length) placeFigures(c, found);
  else for (const list of allFigureLists(c)) for (let i = list.length - 1; i >= 0; i--) if (!list[i].src) list.splice(i, 1); // drop rough first-read boxes
  let cut = 0;
  for (let tries = 0; tries < 2; tries++) { try { cut = await cropFigures(sb, c, images); log.push(`cropped:${cut}`); break; } catch (e) { log.push(`crop error:${(e as Error).message}`); } }
  if (unsure) c.figuresUnconfirmed = unsure; // scoreContent keeps such a paper out of auto-publish
  return { cut, log: log.join(" · ") };
}
