// The scanner's jobs, as plain functions (run in the worker, or here when workers aren't available).
import { findPaper, refineQuad, type Found, type Q4 } from "./detect-core";
import { enhancePixels, levelPixels, rotatePixels, sharpenPixels, shrink, warpPixels, type Img, type Look } from "./image-core";
import { uprightOf } from "./paper";

export type Job =
  | { op: "detect"; img: Img }
  | { op: "page"; img: Img; quad: Q4 | null; hint?: Q4 | null; look: Look; rot: number; exact?: boolean } // exact: corners set by hand, use as they are; hint: corners to fall back on
  | { op: "look"; flat: Img; look: Look }
  | { op: "align"; img: Img }; // the corner model (lib/scan/aligner): async, so the worker runs it itself
export type PageOut = { quad: Q4; found: boolean; flat: Img; out: Img };

const FULL: Q4 = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

export function run(j: Exclude<Job, { op: "align" }>): { out: unknown; transfer: Transferable[] } {
  if (j.op === "detect") return { out: findPaper(j.img.data, j.img.width, j.img.height) as Found | null, transfer: [] };
  if (j.op === "look") { const o = enhancePixels(j.flat, j.look); return { out: o, transfer: [o.data.buffer] }; }
  // a page: find (or sharpen) the corners on a mid-size copy, then straighten and clean the full picture
  let quad = j.quad, found = !!quad || !!j.exact;
  // not found small? look again larger (a page far away or at a steep angle), then fall back on the hint
  if (!quad) {
    for (const size of [320, 512]) { const s = shrink(j.img, size); const f = findPaper(s.data, s.width, s.height); if (f) { quad = f.quad; break; } }
    if (!quad && j.hint) quad = j.hint;
    found = !!quad;
  }
  if (quad && !j.exact) { const m = shrink(j.img, 960); quad = refineQuad(m.data, m.width, m.height, quad); }
  const q = quad || FULL;
  let flat = warpPixels(j.img, q);
  // a fresh scan: level a slight tilt and turn a sideways or upside-down page upright (a hand-set crop or turn stays as set)
  if (!j.exact && !j.rot) { const up = uprightOf(shrink(flat, 520)); flat = rotatePixels(levelPixels(flat, up.angle), up.quarter); }
  else flat = rotatePixels(flat, j.rot);
  const out = sharpenPixels(enhancePixels(flat, j.look));
  const res: PageOut = { quad: q, found, flat, out };
  return { out: res, transfer: [flat.data.buffer, out.data.buffer] };
}
