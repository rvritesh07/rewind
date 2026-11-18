// The hero's ground, drawn in the page itself (no pictures or scripts to wait for): two rolling hills with a grassy
// edge. Blades are generated once with a fixed seed, so the server and the phone draw exactly the same thing.
const W = 1200, H = 300;
function rng(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const back = (x: number) => 92 + 26 * Math.sin((x / W) * Math.PI * 1.3 + 2.2) + 8 * Math.sin(x * 0.009 + 1);
const front = (x: number) => 150 + 30 * Math.sin((x / W) * Math.PI * 1.05 + 0.25) + 10 * Math.sin(x * 0.0085);
function hill(f: (x: number) => number) {
  let d = `M0 ${H} L0 ${f(0).toFixed(1)}`;
  for (let x = 20; x <= W; x += 20) d += ` L${x} ${f(x).toFixed(1)}`;
  return d + ` L${W} ${H} Z`;
}
function blades(f: (x: number) => number, seed: number, from: number, to: number, step: number, hMin: number, hMax: number) {
  const r = rng(seed); let d = "";
  for (let x = from; x < to; x += step * (0.6 + r() * 0.8)) {
    const y = f(x) + 3, h = hMin + r() * (hMax - hMin), lean = (r() - 0.5) * h * 0.55, w = 1.6 + r() * 1.6;
    d += `M${(x - w).toFixed(1)} ${y.toFixed(1)}Q${(x + lean * 0.4).toFixed(1)} ${(y - h * 0.6).toFixed(1)} ${(x + lean).toFixed(1)} ${(y - h).toFixed(1)}Q${(x + lean * 0.5 + w * 0.3).toFixed(1)} ${(y - h * 0.5).toFixed(1)} ${(x + w).toFixed(1)} ${y.toFixed(1)}Z`;
  }
  return d;
}
const BACK = hill(back), FRONT = hill(front);
const BB = blades(back, 7, 0, W, 9, 5, 12);
const F1 = blades(front, 11, 0, W / 3, 5, 9, 26), F2 = blades(front, 23, W / 3, (2 * W) / 3, 5, 9, 26), F3 = blades(front, 37, (2 * W) / 3, W, 5, 9, 26);

export default function CalmHills() {
  return (
    <svg className="calm-hills" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="ch-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--hb1)" /><stop offset="1" stopColor="var(--hb2)" /></linearGradient>
        <linearGradient id="ch-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--hf1)" /><stop offset=".55" stopColor="var(--hf2)" /><stop offset="1" stopColor="var(--hf3)" /></linearGradient>
      </defs>
      <path d={BACK} fill="url(#ch-b)" />
      <path className="sway s0" d={BB} fill="var(--hb1)" />
      <path d={FRONT} fill="url(#ch-f)" />
      <path className="sway s1" d={F1} fill="var(--hf1)" />
      <path className="sway s2" d={F2} fill="var(--hf1)" />
      <path className="sway s3" d={F3} fill="var(--hf1)" />
    </svg>
  );
}
