"use client";
// Document scanning in the browser, no libraries: find the paper's four corners in a camera frame, straighten it
// (perspective warp), and clean it up like a scanner app (white background, dark text).

export type Pt = { x: number; y: number };
export type Quad = [Pt, Pt, Pt, Pt]; // top-left, top-right, bottom-right, bottom-left — in 0..1 of the image
export type Look = "clean" | "color" | "bw";

const FULL: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
export const fullQuad = (): Quad => FULL.map((p) => ({ ...p })) as Quad;

/** Finds the sheet of paper: the largest bright region, then its four outermost corners. Null when unsure. */
export function detectQuad(src: CanvasImageSource, sw: number, sh: number): Quad | null {
  const W = 220, H = Math.max(40, Math.round((sh / sw) * W));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true })!; ctx.drawImage(src, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data, n = W * H;
  // brightness, softened (paper is light and not very colourful; desks, hands and shadows are darker or coloured)
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); g[i] = 0.299 * r + 0.587 * gg + 0.114 * b - 0.35 * (mx - mn); }
  const bl = blur(g, W, H, 2);
  // Otsu: the brightness that best splits "paper" from "not paper"
  const hist = new Array(256).fill(0); for (let i = 0; i < n; i++) hist[Math.max(0, Math.min(255, bl[i] | 0))]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, th = 128;
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF; const v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = t; } }
  const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = bl[i] > th ? 1 : 0;
  close(m, W, H, 2); // fill the dark print inside the page
  // largest connected bright region
  const lab = new Int32Array(n); let bestLab = 0, bestSize = 0, cur = 0; const stack = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (!m[i] || lab[i]) continue; cur++; let sp = 0, size = 0; stack[sp++] = i; lab[i] = cur;
    while (sp) { const k = stack[--sp]; size++; const x = k % W, y = (k / W) | 0;
      if (x > 0 && m[k - 1] && !lab[k - 1]) { lab[k - 1] = cur; stack[sp++] = k - 1; }
      if (x < W - 1 && m[k + 1] && !lab[k + 1]) { lab[k + 1] = cur; stack[sp++] = k + 1; }
      if (y > 0 && m[k - W] && !lab[k - W]) { lab[k - W] = cur; stack[sp++] = k - W; }
      if (y < H - 1 && m[k + W] && !lab[k + W]) { lab[k + W] = cur; stack[sp++] = k + W; } }
    if (size > bestSize) { bestSize = size; bestLab = cur; }
  }
  if (bestSize < n * 0.12) return null;
  // the region's corners: furthest along each diagonal
  let tl = Infinity, tr = -Infinity, br = -Infinity, bl2 = Infinity; const q: Pt[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  for (let i = 0; i < n; i++) {
    if (lab[i] !== bestLab) continue; const x = i % W, y = (i / W) | 0;
    if (x + y < tl) { tl = x + y; q[0] = { x, y }; } if (x - y > tr) { tr = x - y; q[1] = { x, y }; }
    if (x + y > br) { br = x + y; q[2] = { x, y }; } if (x - y < bl2) { bl2 = x - y; q[3] = { x, y }; }
  }
  const quad = q.map((p) => ({ x: (p.x + 0.5) / W, y: (p.y + 0.5) / H })) as Quad;
  return area(quad) > 0.12 && convex(quad) ? quad : null;
}

/** Straightens the page inside quad and returns it as its own canvas (long side at most maxSide). */
export function warp(img: HTMLCanvasElement | ImageBitmap, quad: Quad, maxSide = 2000): HTMLCanvasElement {
  const IW = img.width, IH = img.height;
  const P = quad.map((p) => ({ x: p.x * IW, y: p.y * IH }));
  const len = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
  let w = Math.max(len(P[0], P[1]), len(P[3], P[2])), h = Math.max(len(P[0], P[3]), len(P[1], P[2]));
  const s = Math.min(1, maxSide / Math.max(w, h)); w = Math.max(8, Math.round(w * s)); h = Math.max(8, Math.round(h * s));
  // source pixels
  const sc = document.createElement("canvas"); sc.width = IW; sc.height = IH; const sx = sc.getContext("2d", { willReadFrequently: true })!; sx.drawImage(img, 0, 0);
  const S = sx.getImageData(0, 0, IW, IH).data;
  const Hm = homography([{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }], P);
  const out = document.createElement("canvas"); out.width = w; out.height = h; const ox = out.getContext("2d")!;
  const O = ox.createImageData(w, h); const D = O.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = Hm[6] * x + Hm[7] * y + 1; const u = (Hm[0] * x + Hm[1] * y + Hm[2]) / z, v = (Hm[3] * x + Hm[4] * y + Hm[5]) / z;
    const x0 = Math.max(0, Math.min(IW - 2, u | 0)), y0 = Math.max(0, Math.min(IH - 2, v | 0)), fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0));
    const a = (y0 * IW + x0) * 4, b = a + 4, c = a + IW * 4, e = c + 4, o = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) D[o + k] = (S[a + k] * (1 - fx) + S[b + k] * fx) * (1 - fy) + (S[c + k] * (1 - fx) + S[e + k] * fx) * fy;
    D[o + 3] = 255;
  }
  ox.putImageData(O, 0, 0);
  return out;
}

/** Scanner-app look: lighting evened out so the paper is white and the print dark ("clean"), or black-and-white. */
export function enhance(c: HTMLCanvasElement, look: Look): HTMLCanvasElement {
  const w = c.width, h = c.height; const out = document.createElement("canvas"); out.width = w; out.height = h;
  const ox = out.getContext("2d", { willReadFrequently: true })!; ox.drawImage(c, 0, 0);
  const img = ox.getImageData(0, 0, w, h), d = img.data;
  // the paper's own brightness, everywhere (a very blurred copy): dividing by it removes shadows and uneven light
  const bw = Math.max(8, Math.round(w / 24)), bh = Math.max(8, Math.round(h / 24));
  const bc = document.createElement("canvas"); bc.width = bw; bc.height = bh; const bx = bc.getContext("2d", { willReadFrequently: true })!;
  bx.filter = "blur(2px)"; bx.drawImage(c, 0, 0, bw, bh);
  // brightest nearby value = paper (print is thin), so take a max over a small window before blurring
  const small = bx.getImageData(0, 0, bw, bh).data; const lum = new Float32Array(bw * bh);
  for (let i = 0; i < bw * bh; i++) lum[i] = 0.299 * small[i * 4] + 0.587 * small[i * 4 + 1] + 0.114 * small[i * 4 + 2];
  const mx = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let v = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const xx = Math.min(bw - 1, Math.max(0, x + i)), yy = Math.min(bh - 1, Math.max(0, y + j)); v = Math.max(v, lum[yy * bw + xx]); } mx[y * bw + x] = v; }
  const bg = blur(mx, bw, bh, 2);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(bh - 1.001, (y / h) * bh - 0.5 < 0 ? 0 : (y / h) * bh - 0.5); const y0 = fy | 0, ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(bw - 1.001, (x / w) * bw - 0.5 < 0 ? 0 : (x / w) * bw - 0.5); const x0 = fx | 0, tx = fx - x0;
      const b = (bg[y0 * bw + x0] * (1 - tx) + bg[y0 * bw + x0 + 1] * tx) * (1 - ty) + (bg[(y0 + 1) * bw + x0] * (1 - tx) + bg[(y0 + 1) * bw + x0 + 1] * tx) * ty;
      const o = (y * w + x) * 4; const k = 255 / Math.max(60, b);
      if (look === "color") { for (let j = 0; j < 3; j++) d[o + j] = Math.min(255, d[o + j] * k * 1.02); continue; }
      let v = (0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]) * k; // 0..255+, paper ≈ 255
      v = v >= 235 ? 255 : v <= 60 ? Math.max(0, v - 25) : 255 * Math.pow((v - 35) / 200, 1.35); // whiten paper, deepen print
      if (look === "bw") v = v > 170 ? 255 : 0;
      d[o] = d[o + 1] = d[o + 2] = Math.max(0, Math.min(255, v));
    }
  }
  ox.putImageData(img, 0, 0);
  return out;
}

export function rotate(c: HTMLCanvasElement, quarter = 1): HTMLCanvasElement {
  const t = ((quarter % 4) + 4) % 4; if (!t) return c;
  const o = document.createElement("canvas"); o.width = t % 2 ? c.height : c.width; o.height = t % 2 ? c.width : c.height;
  const x = o.getContext("2d")!; x.translate(o.width / 2, o.height / 2); x.rotate((t * Math.PI) / 2); x.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}

// ---- helpers
function blur(a: Float32Array, w: number, h: number, r: number) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += a[y * w + xx]; c++; } } t[y * w + x] = s / c; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += t[yy * w + x]; c++; } } o[y * w + x] = s / c; }
  return o;
}
function close(m: Uint8Array, w: number, h: number, r: number) {
  const morph = (src: Uint8Array, dilate: boolean) => { const o = new Uint8Array(src.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = dilate ? 0 : 1;
      for (let j = -r; j <= r && (dilate ? !v : v); j++) for (let i = -r; i <= r; i++) { const xx = x + i, yy = y + j; const s = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : src[yy * w + xx]; if (dilate ? s : !s) { v = dilate ? 1 : 0; break; } }
      o[y * w + x] = v; } return o; };
  m.set(morph(morph(m, true), false));
}
export function area(q: Quad) { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; }
function convex(q: Quad) { let sign = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]; const z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x); if (Math.abs(z) < 1e-6) return false; const s = Math.sign(z); if (sign && s !== sign) return false; sign = s; } return true; }
/** 3×3 homography (8 numbers) taking points `from` to points `to`. */
function homography(from: Pt[], to: Pt[]) {
  const A: number[][] = [], b: number[] = [];
  for (let i = 0; i < 4; i++) { const { x, y } = from[i], { x: u, y: v } = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
  // Gaussian elimination
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; } }
  return b.map((v, i) => v / A[i][i]);
}
/** Is the new quad nearly the same as the old one (fraction of the frame)? */
export function near(a: Quad | null, b: Quad | null, tol = 0.025) { if (!a || !b) return false; return a.every((p, i) => Math.abs(p.x - b[i].x) < tol && Math.abs(p.y - b[i].y) < tol); }
