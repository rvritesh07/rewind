// Page image work on plain pixel arrays (no canvas), so it can run in a Web Worker:
// straighten a page from its four corners, clean it up like a scanner, turn it.

import type { Q4, P } from "./detect-core";

export type Img = { data: Uint8ClampedArray; width: number; height: number };
export type Look = "auto" | "gray" | "bw" | "original";

/** Straightens the page inside quad (corners in 0..1) into its own image, long side at most maxSide. */
export function warpPixels(src: Img, quad: Q4, maxSide = 2400): Img {
  const IW = src.width, IH = src.height, S = src.data;
  const p = quad.map((q) => ({ x: q.x * IW, y: q.y * IH }));
  const len = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
  let w = Math.max(len(p[0], p[1]), len(p[3], p[2])), h = Math.max(len(p[0], p[3]), len(p[1], p[2]));
  const s = Math.min(1, maxSide / Math.max(w, h)); w = Math.max(8, Math.round(w * s)); h = Math.max(8, Math.round(h * s));
  const M = homography([{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }], p);
  const D = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const yy = y + 0.5;
    for (let x = 0; x < w; x++) {
      const xx = x + 0.5; const z = M[6] * xx + M[7] * yy + 1;
      const u = (M[0] * xx + M[1] * yy + M[2]) / z - 0.5, v = (M[3] * xx + M[4] * yy + M[5]) / z - 0.5;
      const x0 = u < 0 ? 0 : u > IW - 2 ? IW - 2 : u | 0, y0 = v < 0 ? 0 : v > IH - 2 ? IH - 2 : v | 0;
      const fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0));
      const a = (y0 * IW + x0) * 4, b = a + 4, c = a + IW * 4, e = c + 4, o = (y * w + x) * 4;
      const w00 = (1 - fx) * (1 - fy), w01 = fx * (1 - fy), w10 = (1 - fx) * fy, w11 = fx * fy;
      D[o] = S[a] * w00 + S[b] * w01 + S[c] * w10 + S[e] * w11;
      D[o + 1] = S[a + 1] * w00 + S[b + 1] * w01 + S[c + 1] * w10 + S[e + 1] * w11;
      D[o + 2] = S[a + 2] * w00 + S[b + 2] * w01 + S[c + 2] * w10 + S[e + 2] * w11;
      D[o + 3] = 255;
    }
  }
  return { data: D, width: w, height: h };
}

/**
 * Scanner looks. Every look except "original" first evens out the light: the paper's own colour is estimated
 * everywhere (bright areas, smoothed) and divided out, so shadows and yellow light disappear and the paper turns white.
 */
export function enhancePixels(src: Img, look: Look): Img {
  const { width: w, height: h } = src; const S = src.data; const D = new Uint8ClampedArray(S.length);
  if (look === "original") { D.set(S); return { data: D, width: w, height: h }; }
  const bg = paperLight(src);
  const { gw, gh, r: BR, g: BG, b: BB } = bg; const sx = gw / w, sy = gh / h;
  // speed (a phone does this for millions of pixels): where each column falls on the light grid, worked out once;
  // each row's light, one grid row blended per row; the tone curve looked up in a table
  const X0 = new Int32Array(w), TX = new Float32Array(w);
  for (let x = 0; x < w; x++) { let fx = (x + 0.5) * sx - 0.5; if (fx < 0) fx = 0; if (fx > gw - 1.001) fx = gw - 1.001; X0[x] = fx | 0; TX[x] = fx - X0[x]; }
  const rowR = new Float32Array(gw), rowG = new Float32Array(gw), rowB = new Float32Array(gw);
  const TONE = new Float32Array(2049); for (let i = 0; i <= 2048; i++) TONE[i] = tone(i / 1024);
  for (let y = 0; y < h; y++) {
    let fy = (y + 0.5) * sy - 0.5; if (fy < 0) fy = 0; if (fy > gh - 1.001) fy = gh - 1.001; const y0 = fy | 0, ty = fy - y0;
    for (let i = 0; i < gw; i++) { const k = y0 * gw + i, k2 = k + gw; rowR[i] = BR[k] + (BR[k2] - BR[k]) * ty; rowG[i] = BG[k] + (BG[k2] - BG[k]) * ty; rowB[i] = BB[k] + (BB[k2] - BB[k]) * ty; }
    for (let x = 0; x < w; x++) {
      const x0 = X0[x], tx = TX[x];
      const o = (y * w + x) * 4;
      // 0..1 with the paper at 1
      let r = S[o] / Math.max(40, rowR[x0] + (rowR[x0 + 1] - rowR[x0]) * tx), g = S[o + 1] / Math.max(40, rowG[x0] + (rowG[x0 + 1] - rowG[x0]) * tx), b = S[o + 2] / Math.max(40, rowB[x0] + (rowB[x0 + 1] - rowB[x0]) * tx);
      if (look === "auto") {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        const t = TONE[Math.min(2048, (l * 1024) | 0)]; const k3 = l > 0.001 ? t / l : 0;
        // keep colour, a little richer
        r = t + (r * k3 - t) * 1.25; g = t + (g * k3 - t) * 1.25; b = t + (b * k3 - t) * 1.25;
        D[o] = r * 255; D[o + 1] = g * 255; D[o + 2] = b * 255;
      } else {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        const v = look === "bw" ? (l > 0.74 ? 255 : 0) : TONE[Math.min(2048, (l * 1024) | 0)] * 255;
        D[o] = D[o + 1] = D[o + 2] = v;
      }
      D[o + 3] = 255;
    }
  }
  return { data: D, width: w, height: h };
}
/** Paper → pure white, print → deeper, the middle stays smooth. */
function tone(l: number) {
  if (l >= 0.9) return 1;
  const t = Math.max(0, (l - 0.12) / 0.78); // black point lifted, white point at 0.9
  return Math.pow(t, 1.35);
}

/** The paper's colour at every spot, on a coarse grid: the brightest small patches nearby, smoothed. */
function paperLight(src: Img) {
  const { width: w, height: h, data: S } = src;
  const cell = Math.max(4, Math.round(Math.max(w, h) / 90)); const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell), n = gw * gh;
  const r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n), l = new Float32Array(n);
  for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
    let sr = 0, sg = 0, sb = 0, c = 0;
    const x1 = Math.min(w, (cx + 1) * cell), y1 = Math.min(h, (cy + 1) * cell);
    for (let y = cy * cell; y < y1; y += 2) for (let x = cx * cell; x < x1; x += 2) { const o = (y * w + x) * 4; sr += S[o]; sg += S[o + 1]; sb += S[o + 2]; c++; }
    const k = cy * gw + cx; r[k] = sr / c; g[k] = sg / c; b[k] = sb / c; l[k] = 0.299 * r[k] + 0.587 * g[k] + 0.114 * b[k];
  }
  // brightest cell within 2 cells: print is thin, so nearby there is always bare paper
  const R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n);
  for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
    let best = -1, bk = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const xx = cx + i, yy = cy + j; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const k = yy * gw + xx; if (l[k] > best) { best = l[k]; bk = k; } }
    const k = cy * gw + cx; R[k] = r[bk]; G[k] = g[bk]; B[k] = b[bk];
  }
  for (let it = 0; it < 2; it++) { blurGrid(R, gw, gh, 2); blurGrid(G, gw, gh, 2); blurGrid(B, gw, gh, 2); }
  // a little headroom so the paper reaches white without clipping lightly-coloured areas
  for (let k = 0; k < n; k++) { R[k] *= 0.97; G[k] *= 0.97; B[k] *= 0.97; }
  return { gw: Math.max(2, gw), gh: Math.max(2, gh), r: R, g: G, b: B };
}
function blurGrid(a: Float32Array, w: number, h: number, r: number) {
  const t = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += a[y * w + xx]; c++; } } t[y * w + x] = s / c; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += t[yy * w + x]; c++; } } a[y * w + x] = s / c; }
}

/**
 * Crisper letters for the reader: an unsharp mask (the picture minus a 3×3 blur of itself, added back) on brightness
 * only, so colours don't fringe; near-white paper is left white, so camera noise on bare paper isn't sharpened into specks.
 */
export function sharpenPixels(src: Img, amount = 0.7): Img {
  const { width: w, height: h, data: S } = src; const D = new Uint8ClampedArray(S.length); D.set(S);
  const L = new Float32Array(w * h); for (let i = 0, o = 0; i < w * h; i++, o += 4) L[i] = 0.299 * S[o] + 0.587 * S[o + 1] + 0.114 * S[o + 2];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; const l = L[i]; if (l > 246) continue;
    const b = (L[i - w - 1] + L[i - w] + L[i - w + 1] + L[i - 1] + l + L[i + 1] + L[i + w - 1] + L[i + w] + L[i + w + 1]) / 9;
    const d = (l - b) * amount; const o = i * 4;
    D[o] = S[o] + d; D[o + 1] = S[o + 1] + d; D[o + 2] = S[o + 2] + d;
  }
  return { data: D, width: w, height: h };
}

/** Levels a slightly tilted page: turns it by `deg` (the angle lib/scan/paper uprightOf finds) about its centre, same
 *  size, the corners that come in filled white. */
export function levelPixels(src: Img, deg: number): Img {
  if (!deg) return src;
  const { width: w, height: h, data: S } = src, t = (deg * Math.PI) / 180, c = Math.cos(t), si = Math.sin(t);
  const D = new Uint8ClampedArray(w * h * 4).fill(255), cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x - cx, v = y - cy, sx = u * c - v * si + cx, sy = u * si + v * c + cy;
    if (sx < 0 || sy < 0 || sx >= w - 1 || sy >= h - 1) continue;
    const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, a = (y0 * w + x0) * 4, b = a + 4, e = a + w * 4, f = e + 4, o = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) D[o + k] = S[a + k] * (1 - fx) * (1 - fy) + S[b + k] * fx * (1 - fy) + S[e + k] * (1 - fx) * fy + S[f + k] * fx * fy;
  }
  return { data: D, width: w, height: h };
}

/** Turns an image by quarter turns, clockwise. */
export function rotatePixels(src: Img, quarter: number): Img {
  const t = ((quarter % 4) + 4) % 4; if (!t) return src;
  const { width: w, height: h, data: S } = src; const W2 = t % 2 ? h : w, H2 = t % 2 ? w : h; const D = new Uint32Array(W2 * H2), S32 = new Uint32Array(S.buffer, S.byteOffset, w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = S32[y * w + x];
    if (t === 1) D[x * W2 + (h - 1 - y)] = v; else if (t === 2) D[(h - 1 - y) * W2 + (w - 1 - x)] = v; else D[(w - 1 - x) * W2 + y] = v;
  }
  return { data: new Uint8ClampedArray(D.buffer), width: W2, height: H2 };
}

/** Shrinks (box filter) so the long side is at most max — for detection on big photos. */
export function shrink(src: Img, max: number): Img {
  const { width: w, height: h, data: S } = src; const s = Math.max(w, h) / max; if (s <= 1) return src;
  const W2 = Math.max(1, Math.round(w / s)), H2 = Math.max(1, Math.round(h / s)); const D = new Uint8ClampedArray(W2 * H2 * 4);
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const xa = Math.floor(x * s), xb = Math.max(xa + 1, Math.floor((x + 1) * s)), ya = Math.floor(y * s), yb = Math.max(ya + 1, Math.floor((y + 1) * s));
    let r = 0, g = 0, b = 0, c = 0;
    for (let yy = ya; yy < yb && yy < h; yy++) for (let xx = xa; xx < xb && xx < w; xx++) { const o = (yy * w + xx) * 4; r += S[o]; g += S[o + 1]; b += S[o + 2]; c++; }
    const o = (y * W2 + x) * 4; D[o] = r / c; D[o + 1] = g / c; D[o + 2] = b / c; D[o + 3] = 255;
  }
  return { data: D, width: W2, height: H2 };
}

/** 3×3 homography (8 numbers) taking points `from` to points `to`. */
function homography(from: P[], to: P[]) {
  const A: number[][] = [], b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i], { x: u, y: v } = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  }
  return b.map((v, i) => v / A[i][i]);
}
