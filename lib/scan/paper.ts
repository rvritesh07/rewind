// Pure checks on camera frames and scanned pages (no canvas, so they run in the worker and in tests).
import type { Q4 } from "./detect-core";
import type { Img } from "./image-core";

const lum = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/** Is what the edge finder outlined a sheet of printed paper, and not a screen, a book cover, a table or a blank wall?
 *  Shaped like a sheet, big enough, bright, without much colour, with some print on it. `sig` is a tiny picture of
 *  it, to tell a new page from the one just taken. */
export function paperLike(img: Img, q: Q4): { ok: boolean; sig: number[] } {
  const { data: d, width: W, height: H } = img;
  // corners in pixels; sides and area
  const p = q.map((c) => ({ x: c.x * W, y: c.y * H }));
  const side = (a: number, b: number) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y);
  const w = (side(0, 1) + side(3, 2)) / 2, h = (side(0, 3) + side(1, 2)) / 2;
  const ratio = Math.max(w, h) / Math.max(1, Math.min(w, h));
  let area = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; area += a.x * b.y - b.x * a.y; }
  area = Math.abs(area) / 2;
  // samples on a grid inside the outline (a little in from its edges)
  const GX = 16, GY = 22, L: number[] = []; let sat = 0;
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
    const u = 0.08 + 0.84 * (i + 0.5) / GX, v = 0.08 + 0.84 * (j + 0.5) / GY;
    const x = (1 - v) * ((1 - u) * p[0].x + u * p[1].x) + v * ((1 - u) * p[3].x + u * p[2].x);
    const y = (1 - v) * ((1 - u) * p[0].y + u * p[1].y) + v * ((1 - u) * p[3].y + u * p[2].y);
    const k = ((Math.min(H - 1, Math.max(0, y | 0)) * W) + Math.min(W - 1, Math.max(0, x | 0))) * 4;
    const r = d[k], g = d[k + 1], b = d[k + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    L.push(lum(d, k)); sat += mx ? (mx - mn) / mx : 0;
  }
  const sorted = [...L].sort((a, b) => a - b), med = sorted[sorted.length >> 1];
  const dark = L.filter((x) => x < med * 0.62).length / L.length; // print: some, not most
  sat /= L.length;
  // the tiny picture: 4 × 6 cells of average brightness, relative to the median (so a lighting change doesn't count)
  const sig: number[] = [];
  for (let cy = 0; cy < 6; cy++) for (let cx = 0; cx < 4; cx++) {
    let s = 0, n = 0;
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) if ((i * 4 / GX | 0) === cx && (j * 6 / GY | 0) === cy) { s += L[j * GX + i]; n++; }
    sig.push(n ? s / n / Math.max(1, med) : 0);
  }
  const ok = area >= 0.12 && ratio >= 1.08 && ratio <= 2.1 && med >= 105 && sat <= 0.3 && dark >= 0.006 && dark <= 0.4;
  return { ok, sig };
}

/** How different two tiny pictures are (0 = the same page in the same light). */
export const sigDiff = (a: number[], b: number[]) => a.reduce((s, x, i) => s + Math.abs(x - (b[i] ?? 0)), 0) / Math.max(1, a.length);

/** Which way the print runs on a straightened page: a small tilt to level (degrees, −15…15) and quarter turns to bring
 *  it upright (0–3). Lines of print make sharp peaks when the page is level; lines start at one even left margin and
 *  end raggedly on the right, which tells upright from upside down. Unsure → no turn. */
export function uprightOf(img: Img): { angle: number; quarter: number } {
  const { data: d, width: W, height: H } = img;
  const s = Math.max(1, Math.ceil(Math.max(W, H) / 700)); // look at most ~700 px
  let tot = 0, n = 0;
  for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) { tot += lum(d, (y * W + x) * 4); n++; }
  const cut = Math.min(150, (tot / Math.max(1, n)) * 0.6);
  const xs: number[] = [], ys: number[] = [];
  for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) if (lum(d, (y * W + x) * 4) < cut) { xs.push(x / s); ys.push(y / s); }
  if (xs.length < 200 || xs.length > (n * 0.45)) return { angle: 0, quarter: 0 }; // blank, or a photo rather than print
  // sharpness of the row profile when the page is turned by `deg` (vertical: columns instead of rows)
  const span = Math.ceil(Math.hypot(W, H) / s / 2) + 4, bins = new Int32Array(span * 2 + 2);
  const peak = (deg: number, vertical: boolean) => {
    const t = (deg * Math.PI) / 180, c = Math.cos(t), si = Math.sin(t); bins.fill(0);
    for (let i = 0; i < xs.length; i++) {
      const r = vertical ? xs[i] * c + ys[i] * si : -xs[i] * si + ys[i] * c;
      bins[(Math.round(r / 2) + span) | 0]++;
    }
    let e = 0; for (let i = 0; i < bins.length; i++) e += bins[i] * bins[i]; return e;
  };
  // every degree first, then a quarter-degree around the best
  const search = (vertical: boolean) => {
    let bd = 0, be = -1;
    for (let deg = -15; deg <= 15; deg += 1) { const e = peak(deg, vertical); if (e > be) { be = e; bd = deg; } }
    for (let deg = bd - 0.75; deg <= bd + 0.75; deg += 0.25) { const e = peak(deg, vertical); if (e > be) { be = e; bd = deg; } }
    return { deg: bd, e: be };
  };
  const hz = search(false), vt = search(true);
  const best = vt.e > hz.e ? { ...vt, vertical: true } : { ...hz, vertical: false };
  const flat = peak(0, false);
  // sideways print only when its lines are clearly sharper than any level reading
  let side = false, angle = best.deg;
  if (best.vertical) {
    if (best.e >= hz.e * 1.35) side = true; else angle = hz.deg;
  }
  if (!side && peak(angle, false) < flat * 1.04) angle = 0; // no real gain: leave it as it is
  if (Math.abs(angle) < 0.6) angle = 0;
  // margins: in the levelled frame (turned a quarter anticlockwise when sideways), the even edge is where lines start
  const t = (angle * Math.PI) / 180, c = Math.cos(t), si = Math.sin(t);
  const rows = new Map<number, { a: number; b: number; n: number }>();
  for (let i = 0; i < xs.length; i++) {
    let u = xs[i] * c + ys[i] * si, v = -xs[i] * si + ys[i] * c;
    if (side) { const k = u; u = v; v = -k; }
    const r = Math.round(v / 4), o = rows.get(r);
    if (!o) rows.set(r, { a: u, b: u, n: 1 }); else { o.a = Math.min(o.a, u); o.b = Math.max(o.b, u); o.n++; }
  }
  // touching rows are one line of print
  const merged: { a: number; b: number; n: number }[] = []; let prev = -9;
  for (const k of [...rows.keys()].sort((p, q) => p - q)) {
    const r = rows.get(k)!, m = merged[merged.length - 1];
    if (m && k - prev <= 1) { m.a = Math.min(m.a, r.a); m.b = Math.max(m.b, r.b); m.n += r.n; } else merged.push({ ...r });
    prev = k;
  }
  const lines = merged.filter((r) => r.n >= 6 && r.b - r.a > 40);
  let quarter = 0;
  if (lines.length >= 6) {
    const mad = (v: number[]) => { const m = [...v].sort((p, q) => p - q)[v.length >> 1]; const dv = v.map((x) => Math.abs(x - m)).sort((p, q) => p - q); return dv[dv.length >> 1]; };
    const start = mad(lines.map((r) => r.a)), end = mad(lines.map((r) => r.b));
    const startEven = start * 2.5 < end && end > 6, endEven = end * 2.5 < start && start > 6;
    // rotatePixels turns clockwise: the anticlockwise reading above is 3 quarters; the other way round is 1
    quarter = side ? (startEven ? 3 : endEven ? 1 : 0) : endEven ? 2 : 0;
  }
  return { angle, quarter };
}
