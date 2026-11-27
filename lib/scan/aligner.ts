// DocAligner (github.com/DocsaidLab/DocAligner, Apache-2.0): a small neural network (LCNet, 4.8 MB) that finds a
// page's four corners from a 256×256 picture, also where the edge finder struggles (a white page on a light table,
// a hand over an edge, a curled corner). Runs in the scanner's worker with ONNX Runtime (WebAssembly, CPU).
// Pre- and post-processing follow the authors' Python package: BGR, 0–1, stretched to 256×256; per corner a
// 128×128 heatmap, kept above 0.3, the biggest blob's centre.
import type { Img } from "./image-core";
import type { Found, Q4 } from "./detect-core";

const MODEL = "/models/docaligner/lcnet100_h_e_bifpn_256_fp32.onnx", S = 256;

/** The four corners from the model's heatmaps (4 × h × w, top-left, top-right, bottom-right, bottom-left). */
export function cornersFromHeatmap(hm: Float32Array, h: number, w: number): Found | null {
  const quad: { x: number; y: number }[] = []; let score = 1;
  const seen = new Uint8Array(w * h), stack: number[] = [];
  for (let c = 0; c < 4; c++) {
    const o = c * w * h; let peak = 0; seen.fill(0);
    let best = { n: 0, sx: 0, sy: 0 };
    for (let i = 0; i < w * h; i++) {
      const v = hm[o + i]; if (v > peak) peak = v;
      if (v < 0.3 || seen[i]) continue;
      // the blob this pixel belongs to (8 neighbours)
      let n = 0, sx = 0, sy = 0; stack.push(i); seen[i] = 1;
      while (stack.length) {
        const k = stack.pop()!, x = k % w, y = (k / w) | 0; n++; sx += x; sy += y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = yy * w + xx; if (!seen[j] && hm[o + j] >= 0.3) { seen[j] = 1; stack.push(j); }
        }
      }
      if (n > best.n) best = { n, sx, sy };
    }
    if (!best.n) return null;
    quad.push({ x: (best.sx / best.n + 0.5) / w, y: (best.sy / best.n + 0.5) / h }); score = Math.min(score, peak);
  }
  return { quad: quad as Q4, score };
}

/** A picture stretched to 256×256, as the model wants it: blue, green, red planes, 0–1. */
export function toInput(img: Img): Float32Array {
  const out = new Float32Array(3 * S * S), { data: D, width: W, height: H } = img;
  for (let y = 0; y < S; y++) {
    const fy = Math.min(H - 1, Math.max(0, ((y + 0.5) * H) / S - 0.5)), y0 = fy | 0, y1 = Math.min(H - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < S; x++) {
      const fx = Math.min(W - 1, Math.max(0, ((x + 0.5) * W) / S - 0.5)), x0 = fx | 0, x1 = Math.min(W - 1, x0 + 1), tx = fx - x0;
      for (let ch = 0; ch < 3; ch++) { // RGBA in → BGR out
        const a = D[(y0 * W + x0) * 4 + ch], b = D[(y0 * W + x1) * 4 + ch], c = D[(y1 * W + x0) * 4 + ch], d = D[(y1 * W + x1) * 4 + ch];
        out[(2 - ch) * S * S + y * S + x] = ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty) / 255;
      }
    }
  }
  return out;
}

type Ort = typeof import("onnxruntime-web/wasm");
let session: Promise<{ ort: Ort; s: import("onnxruntime-web/wasm").InferenceSession } | null> | null = null;
function load() {
  return (session ??= (async () => {
    try {
      const ort = await import("onnxruntime-web/wasm");
      ort.env.wasm.wasmPaths = "/ort/"; ort.env.wasm.numThreads = 1; // threads need cross-origin isolation, which the site doesn't have
      return { ort, s: await ort.InferenceSession.create(MODEL, { executionProviders: ["wasm"] }) };
    } catch (e) { console.warn("corner model unavailable", e); return null; }
  })());
}

/** The page's corners (0–1) from any picture, or null (no page, or the model couldn't load). */
export async function align(img: Img): Promise<Found | null> {
  const m = await load(); if (!m) return null;
  const r = await m.s.run({ img: new m.ort.Tensor("float32", toInput(img), [1, 3, S, S]) });
  const t = r.heatmap; const [, , h, w] = t.dims as number[];
  const f = cornersFromHeatmap(t.data as Float32Array, h, w);
  return f && f.score >= 0.5 ? f : null;
}
