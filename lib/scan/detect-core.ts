// Finding a sheet of paper in a small camera frame — pure maths on RGBA pixels, so it runs in a Web Worker.
// Several guesses at "what is paper" (light and colourless at different cut-offs), each turned into a four-cornered
// shape, then every side is snapped onto the strongest straight edge nearby. The guess whose sides sit on real
// edges, with paper inside and something else outside, wins. Works on busy backgrounds (bedsheets, wood, tiles).

export type P = { x: number; y: number };
export type Q4 = [P, P, P, P]; // top-left, top-right, bottom-right, bottom-left, in 0..1
export type Found = { quad: Q4; score: number };

export function findPaper(rgba: Uint8ClampedArray | Uint8Array, W: number, H: number): Found | null {
  const n = W * H; const ctx = makeCtx(rgba, W, H); const { ws } = ctx;
  const cands: Q4[] = [];

  // 1) straight edges (orientation-aware Hough), combined two-by-two into quadrilaterals
  const lines = houghLines(ctx, 40);
  const B = 0.5; // the frame's own borders, for a page that runs off the picture
  const border: Line[] = [{ t: 0, r: B, v: 0, edge: true }, { t: Math.PI / 2, r: B, v: 0, edge: true }, { t: Math.PI, r: -(W - B), v: 0, edge: true }, { t: -Math.PI / 2, r: -(H - B), v: 0, edge: true }]; // normals point into the picture
  const all = [...lines, ...border];
  const pairs: [Line, Line][] = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    // opposite sides of a light page: edges facing each other (gradients point inwards), far enough apart
    if (Math.abs(angDiff(a.t, b.t)) < Math.PI - 0.45) continue;
    if (-b.r - a.r < Math.min(W, H) * 0.18) continue;
    pairs.push([a, b]);
  }
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
    const [a, b] = pairs[i], [c, d] = pairs[j];
    const t = Math.abs(angDiff(a.t, c.t)) % Math.PI; if (t < 0.8 || t > Math.PI - 0.8) continue;
    if ([a, b, c, d].filter((l) => l.edge).length > 2) continue;
    const pts = [meet(a, c), meet(c, b), meet(b, d), meet(d, a)]; if (pts.some((p) => !p)) continue;
    const q = order(pts as Q4); if (!convex(q)) continue;
    if (q.some((p) => p.x < -W * 0.02 || p.y < -H * 0.02 || p.x > W * 1.02 || p.y > H * 1.02)) continue;
    cands.push(q);
  }

  // 2) the brightest blobs, as a back-up when an edge is too faint for (1)
  const sorted = Float32Array.from(ws).sort(); const pct = (p: number) => sorted[Math.min(n - 1, Math.floor(p * n))];
  const m = new Uint8Array(n);
  for (const th of new Set([otsu(ws), pct(0.5), pct(0.7)].map(Math.round))) {
    for (let i = 0; i < n; i++) m[i] = ws[i] > th ? 1 : 0;
    morph(m, W, H, 1, false); morph(m, W, H, 1, true); morph(m, W, H, 2, true); morph(m, W, H, 2, false);
    for (const comp of components(m, W, H, n * 0.06, 2)) for (const raw of cornersOf(comp, W)) if (convex(raw)) cands.push(snap(raw, ctx));
  }

  // a quick look at every candidate, then a careful one at the most promising
  const quick = cands.map((q) => ({ q, s: score(q, ctx, 5) })).filter((x) => x.s > 0.3).sort((a, b) => b.s - a.s).slice(0, 30);
  let best: Q4 | null = null, bs = 0;
  for (const { q } of quick) { const s = score(q, ctx); if (s > bs) { bs = s; best = q; } }
  if (!best || bs < 0.5) return null;
  best = snap(best, ctx);
  return { quad: best.map((p) => ({ x: clamp(p.x / W, 0, 1), y: clamp(p.y / H, 0, 1) })) as Q4, score: bs };
}

/** Sharpens a quad found on a small frame against a bigger copy of the same picture. */
export function refineQuad(rgba: Uint8ClampedArray | Uint8Array, W: number, H: number, quad: Q4): Q4 {
  const ctx = makeCtx(rgba, W, H); let q = quad.map((p) => ({ x: p.x * W, y: p.y * H })) as Q4;
  q = snap(snap(q, ctx), ctx);
  return q.map((p) => ({ x: clamp(p.x / W, 0, 1), y: clamp(p.y / H, 0, 1) })) as Q4;
}

function makeCtx(rgba: Uint8ClampedArray | Uint8Array, W: number, H: number): Ctx {
  const n = W * H;
  // whiteness: bright and colourless — paper stands out from coloured or darker surroundings
  const wt = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const mx = r > g ? (r > b ? r : b) : g > b ? g : b, mn = r < g ? (r < b ? r : b) : g < b ? g : b;
    wt[i] = 0.299 * r + 0.587 * g + 0.114 * b - 0.9 * (mx - mn);
  }
  const ws = boxBlur(wt, W, H, 1);
  const gx = new Float32Array(n), gy = new Float32Array(n), gm = new Float32Array(n);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    const a = ws[i - W - 1], b = ws[i - W], c = ws[i - W + 1], d = ws[i - 1], e = ws[i + 1], f = ws[i + W - 1], g = ws[i + W], h = ws[i + W + 1];
    const X = (c + 2 * e + h) - (a + 2 * d + f), Y = (f + 2 * g + h) - (a + 2 * b + c);
    gx[i] = X; gy[i] = Y; gm[i] = Math.hypot(X, Y);
  }
  return { W, H, ws, gx, gy, gm };
}

type Ctx = { W: number; H: number; ws: Float32Array; gx: Float32Array; gy: Float32Array; gm: Float32Array };
type Line = { t: number; r: number; v: number; edge?: boolean }; // x·cos t + y·sin t = r
const angDiff = (a: number, b: number) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
function meet(a: Line, b: Line): P | null {
  const c1 = Math.cos(a.t), s1 = Math.sin(a.t), c2 = Math.cos(b.t), s2 = Math.sin(b.t); const den = c1 * s2 - s1 * c2; if (Math.abs(den) < 0.2) return null;
  return { x: (a.r * s2 - b.r * s1) / den, y: (c1 * b.r - c2 * a.r) / den };
}

/** Strongest straight edges. Each strong-gradient pixel votes only for lines running across its gradient. */
function houghLines(c: Ctx, keep: number): Line[] {
  const { W, H, gx, gy, gm } = c; const n = W * H;
  const NT = 180, D = Math.ceil(Math.hypot(W, H)), NR = 2 * D + 1; // theta over the full circle in 2° steps keeps the side (polarity)
  const acc = new Float32Array(NT * NR);
  const cs = new Float32Array(NT), sn = new Float32Array(NT); for (let k = 0; k < NT; k++) { const t = (k / NT) * 2 * Math.PI - Math.PI; cs[k] = Math.cos(t); sn[k] = Math.sin(t); }
  // threshold: a strong gradient for this picture
  let mx = 0; for (let i = 0; i < n; i++) if (gm[i] > mx) mx = gm[i];
  const T = Math.max(28, mx * 0.06);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x, g = gm[i]; if (g < T) continue;
    // keep only thin ridge pixels (local max across the edge)
    const ux = gx[i] / g, uy = gy[i] / g; const fx = Math.round(ux), fy = Math.round(uy);
    if (gm[i + fy * W + fx] > g || gm[i - fy * W - fx] > g) continue;
    // the gradient points from dark to light; the line's normal t points the same way
    const t0 = Math.atan2(uy, ux); const k0 = Math.round(((t0 + Math.PI) / (2 * Math.PI)) * NT);
    const w = Math.min(g, 400);
    for (let dk = -3; dk <= 3; dk++) {
      const k = (k0 + dk + NT) % NT; const r = Math.round(x * cs[k] + y * sn[k]) + D;
      acc[k * NR + r] += w * (1 - Math.abs(dk) * 0.15);
    }
  }
  // peaks
  const peaks: Line[] = [];
  const minV = Math.min(W, H) * 0.18 * T; // roughly a fifth of the frame of steady edge
  for (let k = 0; k < NT; k++) for (let r = 1; r < NR - 1; r++) {
    const v = acc[k * NR + r]; if (v < minV) continue; let isMax = true;
    for (let dk = -3; dk <= 3 && isMax; dk++) for (let dr = -4; dr <= 4; dr++) { if (!dk && !dr) continue; const kk = (k + dk + NT) % NT, rr = r + dr; if (rr < 0 || rr >= NR) continue; const u = acc[kk * NR + rr]; if (u > v || (u === v && (dk < 0 || (dk === 0 && dr < 0)))) { isMax = false; break; } }
    if (isMax) peaks.push({ t: (k / NT) * 2 * Math.PI - Math.PI, r: r - D, v });
  }
  return peaks.sort((a, b) => b.v - a.v).slice(0, keep);
}

// ---- pieces

type Comp = { size: number; px: Int32Array };
function components(m: Uint8Array, W: number, H: number, minSize: number, keep: number): Comp[] {
  const n = W * H, lab = new Int32Array(n), stack = new Int32Array(n); let cur = 0; const out: Comp[] = [];
  for (let i = 0; i < n; i++) {
    if (!m[i] || lab[i]) continue; cur++; let sp = 0, size = 0; const px: number[] = []; stack[sp++] = i; lab[i] = cur;
    while (sp) {
      const k = stack[--sp]; size++; px.push(k); const x = k % W;
      if (x > 0 && m[k - 1] && !lab[k - 1]) { lab[k - 1] = cur; stack[sp++] = k - 1; }
      if (x < W - 1 && m[k + 1] && !lab[k + 1]) { lab[k + 1] = cur; stack[sp++] = k + 1; }
      if (k >= W && m[k - W] && !lab[k - W]) { lab[k - W] = cur; stack[sp++] = k - W; }
      if (k < n - W && m[k + W] && !lab[k + W]) { lab[k + W] = cur; stack[sp++] = k + W; }
    }
    if (size >= minSize) out.push({ size, px: Int32Array.from(px) });
  }
  return out.sort((a, b) => b.size - a.size).slice(0, keep);
}

/** Two guesses at a region's corners: extremes along the diagonals (a tilted page) and along the axes (a page turned ~45°). */
function cornersOf(c: Comp, W: number): Q4[] {
  let a = Infinity, b = -Infinity, cc = -Infinity, d = Infinity; const D: P[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  let l = Infinity, r = -Infinity, t = Infinity, bo = -Infinity; const A: P[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  for (const k of c.px) {
    const x = k % W + 0.5, y = ((k / W) | 0) + 0.5;
    if (x + y < a) { a = x + y; D[0] = { x, y }; } if (x - y > b) { b = x - y; D[1] = { x, y }; }
    if (x + y > cc) { cc = x + y; D[2] = { x, y }; } if (x - y < d) { d = x - y; D[3] = { x, y }; }
    if (y < t) { t = y; A[0] = { x, y }; } if (x > r) { r = x; A[1] = { x, y }; }
    if (y > bo) { bo = y; A[2] = { x, y }; } if (x < l) { l = x; A[3] = { x, y }; }
  }
  return [D as Q4, order(A as Q4)];
}

/** Puts four points in top-left, top-right, bottom-right, bottom-left order. */
export function order(q: Q4): Q4 {
  const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
  const s = [...q].sort((p, r) => Math.atan2(p.y - cy, p.x - cx) - Math.atan2(r.y - cy, r.x - cx)); // clockwise from left
  // start at the one closest to top-left
  let k = 0, bd = Infinity; s.forEach((p, i) => { const v = p.x + p.y; if (v < bd) { bd = v; k = i; } });
  return [s[k], s[(k + 1) % 4], s[(k + 2) % 4], s[(k + 3) % 4]] as Q4;
}

/** Moves each side onto the strongest inward-facing edge within a few pixels, then re-intersects the sides. */
function snap(q: Q4, c: Ctx): Q4 {
  const { W, H, gx, gy } = c; const lines: { p: P; d: P }[] = [];
  for (let s = 0; s < 4; s++) {
    const a = q[s], b = q[(s + 1) % 4]; const L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 4) return q;
    const { dx, dy, nx, ny } = sideFrame(q, s);
    const R = Math.max(3, Math.round(Math.min(W, H) * 0.035)); const pts: P[] = []; const steps = Math.max(8, Math.round(L / 2));
    for (let k = 1; k < steps; k++) {
      const f = k / steps; if (f < 0.08 || f > 0.92) continue;
      const px = a.x + (b.x - a.x) * f, py = a.y + (b.y - a.y) * f; let bv = 0, bo = 0;
      for (let o = -R; o <= R; o++) {
        const x = Math.round(px + nx * o), y = Math.round(py + ny * o); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
        const i = y * W + x; const v = -(gx[i] * nx + gy[i] * ny) - 0.15 * Math.abs(o); // brighter inside
        if (v > bv) { bv = v; bo = o; }
      }
      if (bv > 40) pts.push({ x: px + nx * bo, y: py + ny * bo });
    }
    lines.push(pts.length >= Math.max(5, steps * 0.3) ? fitLine(pts, { x: dx, y: dy }) : { p: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d: { x: dx, y: dy } });
  }
  const out: P[] = [];
  for (let s = 0; s < 4; s++) {
    const p = cross(lines[(s + 3) % 4], lines[s]);
    out.push(!p || Math.hypot(p.x - q[s].x, p.y - q[s].y) > Math.min(W, H) * 0.06 ? q[s] : p);
  }
  return convex(out as Q4) ? (out as Q4) : q;
}
/** A side's direction and its outward normal. */
function sideFrame(q: Q4, s: number) {
  const a = q[s], b = q[(s + 1) % 4]; const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
  const dx = (b.x - a.x) / L, dy = (b.y - a.y) / L; let nx = -dy, ny = dx;
  if (nx * (cx - (a.x + b.x) / 2) + ny * (cy - (a.y + b.y) / 2) > 0) { nx = -nx; ny = -ny; }
  return { dx, dy, nx, ny, L };
}

/** Least-squares line through points, trimming the worst third once (leaf edges, glare). */
function fitLine(pts: P[], dir0: P): { p: P; d: P } {
  const fit = (ps: P[]) => {
    let mx = 0, my = 0; for (const p of ps) { mx += p.x; my += p.y; } mx /= ps.length; my /= ps.length;
    let sxx = 0, syy = 0, sxy = 0; for (const p of ps) { const X = p.x - mx, Y = p.y - my; sxx += X * X; syy += Y * Y; sxy += X * Y; }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy); let d = { x: Math.cos(th), y: Math.sin(th) };
    if (d.x * dir0.x + d.y * dir0.y < 0) d = { x: -d.x, y: -d.y };
    return { p: { x: mx, y: my }, d };
  };
  let l = fit(pts);
  const dist = (p: P) => Math.abs((p.x - l.p.x) * -l.d.y + (p.y - l.p.y) * l.d.x);
  const keep = [...pts].sort((a, b) => dist(a) - dist(b)).slice(0, Math.max(4, Math.ceil(pts.length * 0.66)));
  l = fit(keep);
  // a side can't swing far from where the region said it was
  if (Math.abs(l.d.x * dir0.x + l.d.y * dir0.y) < Math.cos(0.35)) return { p: l.p, d: dir0 };
  return l;
}
function cross(a: { p: P; d: P }, b: { p: P; d: P }): P | null {
  const den = a.d.x * b.d.y - a.d.y * b.d.x; if (Math.abs(den) < 0.15) return null;
  const t = ((b.p.x - a.p.x) * b.d.y - (b.p.y - a.p.y) * b.d.x) / den;
  return { x: a.p.x + a.d.x * t, y: a.p.y + a.d.y * t };
}

/** 0..1: how page-like this shape is — edges all round (light inside, darker outside), a clear step in whiteness, a sensible size. */
function score(q: Q4, c: Ctx, step = 1.5): number {
  const { W, H, ws, gx, gy } = c;
  const A = areaOf(q), frame = W * H; if (A < frame * 0.1 || A > frame * 1.0) return 0;
  let sup = 0, minSup = 1, con = 0, border = 0;
  for (let s = 0; s < 4; s++) {
    const a = q[s], b = q[(s + 1) % 4]; const { nx, ny, L } = sideFrame(q, s);
    const steps = Math.max(step > 2 ? 6 : 12, Math.round(L / step)); let hit = 0, seen = 0, off = 0, ci = 0, co = 0, cn = 0;
    for (let k = 1; k < steps; k++) {
      const f = k / steps; const px = a.x + (b.x - a.x) * f, py = a.y + (b.y - a.y) * f;
      if (px < 2.5 || py < 2.5 || px > W - 3.5 || py > H - 3.5) { off++; continue; }
      seen++; let g = 0;
      for (let o = -1.5; o <= 1.5; o += 0.75) { const i = Math.round(py + ny * o) * W + Math.round(px + nx * o); const v = -(gx[i] * nx + gy[i] * ny); if (v > g) g = v; }
      if (g > 45) hit++;
      const ix = Math.round(px - nx * 4), iy = Math.round(py - ny * 4), ox = Math.round(px + nx * 4), oy = Math.round(py + ny * 4);
      if (ox >= 0 && oy >= 0 && ox < W && oy < H && ix >= 0 && iy >= 0 && ix < W && iy < H) { ci += ws[iy * W + ix]; co += ws[oy * W + ox]; cn++; }
    }
    if (off > (steps - 1) * 0.7) { border++; sup += 0.4; minSup = Math.min(minSup, 0.4); con += 0.3; continue; } // runs along the picture's edge
    const r = seen ? hit / seen : 0; sup += r; minSup = Math.min(minSup, r);
    con += cn ? clamp((ci - co) / cn / 40, 0, 1) : 0;
  }
  if (border > 2) return 0;
  // the inside must look like paper at all (not a dark or black frame)
  let inside = 0, cnt = 0; const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
  for (let k = 0; k < 4; k++) for (const f of [0.3, 0.6]) { const x = Math.round(cx + (q[k].x - cx) * f), y = Math.round(cy + (q[k].y - cy) * f); if (x >= 0 && y >= 0 && x < W && y < H) { inside += ws[y * W + x]; cnt++; } }
  if (!cnt || inside / cnt < 70) return 0;
  sup /= 4; con /= 4;
  const big = clamp((A / frame - 0.1) / 0.3, 0, 1);
  return clamp(0.35 * sup + 0.25 * minSup + 0.2 * con + 0.1 * big + 0.1 * rectangularity(q), 0, 1);
}
/** 1 for right angles, less for skewed shapes. */
function rectangularity(q: Q4) {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[(i + 3) % 4], b = q[i], c = q[(i + 1) % 4];
    const u = { x: a.x - b.x, y: a.y - b.y }, v = { x: c.x - b.x, y: c.y - b.y };
    const cos = Math.abs((u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y) || 1)); s += 1 - Math.min(1, cos / 0.6);
  }
  return s / 4;
}

export function areaOf(q: { x: number; y: number }[]) { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; }
export function convex(q: { x: number; y: number }[]) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]; const z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(z) < 1e-9) return false; const s = Math.sign(z); if (sign && s !== sign) return false; sign = s;
  }
  return true;
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function otsu(a: Float32Array) {
  const hist = new Float64Array(256); for (let i = 0; i < a.length; i++) hist[clamp(a[i] | 0, 0, 255)]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, th = 128; const n = a.length;
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += t * hist[t]; const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2; if (v > best) { best = v; th = t; } }
  return th;
}
function boxBlur(a: Float32Array, w: number, h: number, r: number) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += a[y * w + xx]; c++; } } t[y * w + x] = s / c; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += t[yy * w + x]; c++; } } o[y * w + x] = s / c; }
  return o;
}
/** In-place square dilate (grow) or erode, radius r, done as two 1-D passes. */
function morph(m: Uint8Array, w: number, h: number, r: number, grow: boolean) {
  const t = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = grow ? 0 : 1; for (let k = -r; k <= r; k++) { const xx = x + k; const s = xx < 0 || xx >= w ? (grow ? 0 : 1) : m[y * w + xx]; if (grow ? s : !s) { v = grow ? 1 : 0; break; } } t[y * w + x] = v;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = grow ? 0 : 1; for (let k = -r; k <= r; k++) { const yy = y + k; const s = yy < 0 || yy >= h ? (grow ? 0 : 1) : t[yy * w + x]; if (grow ? s : !s) { v = grow ? 1 : 0; break; } } m[y * w + x] = v;
  }
}
