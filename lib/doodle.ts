// Hand-drawn, wobbling doodles for the empty and waiting screens. A doodle is a few lines of points (lib/doodles.ts);
// this draws them as if with a marker: three slightly different takes of every line, flipped through by CSS
// (components/doodle.css), so the pen seems to shake. Everything is part of the page itself: no player and no file to
// download, so it's there with the words even on a very slow connection.
//
// A shape is "<paint><kind> x,y x,y …"
//   paint: w paper fill, y yellow fill (a little off the outline, like a rushed print), i ink fill, k ink line, t thin line, d ink line that can be drawn on
//   kind:  L corners, Z closed corners, S smooth, C closed smooth, O oval (centre, radii)
// A nested list is a group that can move: [class, ...shapes].
export type Part = string | [string, ...Part[]];
export type Doodle = Part[];
type P = [number, number];

const TAKES = 3;
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** The points a hand would pass through on its way, close enough together to wobble. true = a corner. */
function trail(kind: string, p: P[]): [number, number, boolean][] {
  const out: [number, number, boolean][] = [];
  if (kind === "O") { // round once and a bit past the start, never quite meeting it
    const [[cx, cy], [rx, ry]] = p, n = Math.max(9, Math.round((rx + ry) / 4));
    for (let i = 0; i <= n + 1; i++) { const a = -2 + (i / n) * 2 * Math.PI, k = 1 + (i / n - .5) * .05; out.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, false]); }
    return out;
  }
  const closed = kind === "Z" || kind === "C", smooth = kind === "S" || kind === "C", N = p.length;
  const at = (i: number) => (closed ? p[(i + N) % N] : p[Math.max(0, Math.min(N - 1, i))]);
  for (let i = 0; i < (closed ? N : N - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / (smooth ? 14 : 21)));
    for (let j = 0; j < n; j++) {
      const t = j / n, mix = (k: 0 | 1) => (smooth
        ? .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
        : b[k] + (c[k] - b[k]) * t);
      out.push([mix(0), mix(1), !smooth && !j]);
    }
  }
  const e = closed ? p[0] : p[N - 1]; out.push([e[0], e[1], !smooth]);
  return out;
}
function stroke(shape: string, take: number, dx = 0, dy = 0) {
  const [head, ...rest] = shape.split(" "), kind = head.at(-1)!, p = rest.map((x) => x.split(",").map(Number) as P);
  let h = 7 + take * 7919; for (const c of shape) h = (h * 31 + c.charCodeAt(0)) % 2147483647;
  const r = rng(h || 1); r(); r();
  const small = kind === "O" && p[1][0] < 9 ? .35 : 1; // an eye may tremble, not melt
  const q = trail(kind, p).map(([x, y, k]) => [x + dx + (r() - .5) * 2.7 * small, y + dy + (r() - .5) * 2.7 * small, k] as const);
  if (kind === "Z" || kind === "C") q[q.length - 1] = q[0]; // closed: end where it began
  // steps from the point before, to one decimal: half the size of full coordinates
  let d = "", X = 0, Y = 0;
  const go = (c: string, ...to: [number, number][]) => { let x = X, y = Y; d += c + to.map(([a, b]) => { x = Math.round(a * 10); y = Math.round(b * 10); return num((x - X) / 10) + num((y - Y) / 10); }).join(""); X = x; Y = y; };
  go("M", [q[0][0], q[0][1]]);
  for (let i = 1; i < q.length; i++) {
    const [x, y, corner] = q[i], n = q[i + 1];
    if (corner || !n) go("l", [x, y]); else go("q", [x, y], [(x + n[0]) / 2, (y + n[1]) / 2]);
  }
  return d;
}
const num = (v: number) => (v < 0 ? "" : " ") + String(v).replace(/^(-?)0\./, "$1.");
function layer(shapes: string[]) {
  let out = "";
  for (let t = 0; t < TAKES; t++) {
    const by: Record<string, string> = {}; // within a layer: fills first, lines on top
    for (const s of shapes) { const paint = s.slice(0, s.indexOf(" ") - 1); for (const c of paint) by[c] = (by[c] || "") + (c === "y" && paint.length > 1 ? stroke(s, t, 4, 3) : stroke(s, t)); }
    out += `<g class="b${t}">${[..."wyiktd"].filter((c) => by[c]).map((c) => `<path class="${c}" d="${by[c]}"${c === "d" ? ' pathLength="1"' : ""}/>`).join("")}</g>`;
  }
  return out;
}
const draw = (g: Part[]): string => {
  let out = "", run: string[] = []; const flush = () => { if (run.length) out += layer(run); run = []; };
  for (const p of g) if (typeof p === "string") { if (p[0] === "w" && run.some((x) => /^\w*y/.test(x))) flush(); run.push(p); } else { flush(); out += `<g class="${p[0]}">${draw(p.slice(1) as Part[])}</g>`; }
  flush(); return out;
};
const done = new WeakMap<Doodle, string>();
/** The inside of the <svg viewBox="0 0 200 200">. The same every time, on the server and in the browser. */
export const ink = (d: Doodle) => { let s = done.get(d); if (s === undefined) done.set(d, s = draw(d)); return s; };
