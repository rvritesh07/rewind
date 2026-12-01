// Small still drawings for the info pages, drawn like the home page's Paper Hero and Contribute cards: soft white
// shapes on the sky photo, no outlines. Pure SVG, nothing to load.
export type ArtName = "about" | "privacy" | "terms" | "refunds" | "shipping" | "contact" | "removal";

// White only. Black (INK) just where a detail sits on a white shape and would vanish otherwise; faint shading and text
// lines are black at low strength (SOFT, PALE) so no other colour comes in.
const INK = "#141B34";
const SOFT = { fill: INK, fillOpacity: 0.07 }, PALE = { fill: INK, fillOpacity: 0.2 };
const W = { fill: "#fff", fillOpacity: 0.95 };
const line = (c: string, w = 3) => ({ fill: "none", stroke: c, strokeWidth: w, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });
const Bars = ({ x, y, w, gap = 8 }: { x: number; y: number; w: number[]; gap?: number }) => (
  <g {...PALE}>{w.map((n, i) => <rect key={i} x={x} y={y + i * gap} width={n} height="3" rx="1.5" />)}</g>
);

// One clear picture per page, in the home cards' soft white. Only a detail that would vanish on white (the lock, the
// signature, the pen, ₹, @, the tick) is drawn in black.
const ART: Record<ArtName, React.ReactNode> = {
  // a shield with a padlock: your data is kept safe
  privacy: <>
    <path {...W} d="M104 8l36 13v25c0 26-16 42-36 50-20-8-36-24-36-50V21z" />
    <path {...SOFT} d="M104 18l26 9v19c0 19-11 32-26 39z" />
    <path {...line(INK, 4.5)} d="M95 50v-6a9 9 0 0 1 18 0v6" />
    <rect x="89" y="49" width="30" height="24" rx="5" fill={INK} />
    <circle cx="104" cy="59" r="3.4" fill="#fff" /><rect x="102.4" y="60" width="3.2" height="7" rx="1.6" fill="#fff" />
  </>,
  // a page of rules being signed with a pen
  terms: <>
    <g transform="translate(80 10) rotate(-5)">
      <rect width="56" height="74" rx="6" {...W} />
      <rect x="10" y="11" width="24" height="5" rx="2.5" {...SOFT} />
      <Bars x={10} y={24} w={[36, 30, 36, 24]} />
      <path {...line(INK, 2.6)} d="M10 62c4-6 7-6 8 0s5 4 8-1 5-3 7 1 4 2 8-2" />
    </g>
    <g transform="translate(128 70) rotate(-48)">
      <path fill={INK} fillOpacity=".5" d="M0 0l9-4.5v9z" /><rect x="9" y="-4.5" width="44" height="9" rx="3" fill={INK} /><rect x="15" y="-4.5" width="4" height="9" fill="#fff" fillOpacity=".9" />
    </g>
  </>,
  // a rupee coin with an arrow turning back around it: money returned
  refunds: <>
    <circle cx="108" cy="54" r="30" {...W} />
    <circle cx="108" cy="54" r="22" fill="none" stroke={INK} strokeOpacity=".1" strokeWidth="3" />
    <text x="108" y="64" textAnchor="middle" fontSize="28" fontWeight="700" fill={INK} fontFamily="Inter, system-ui, sans-serif">₹</text>
    <path {...line("#fff", 4)} d="M66 62a43 43 0 0 0 74 18" />
    <path fill="#fff" d="M60 52l4 15 12-9z" />
  </>,
  // a phone showing a tick, with motion lines: delivered to your account at once
  shipping: <>
    <g {...line("#fff", 3)} strokeOpacity=".85"><path d="M44 44h22M36 56h30M48 68h18" /></g>
    <rect x="80" y="12" width="48" height="86" rx="10" {...W} />
    <rect x="86" y="22" width="36" height="62" rx="4" {...SOFT} />
    <circle cx="104" cy="48" r="13" fill={INK} />
    <path {...line("#fff", 3.4)} d="M98 48l4 4 8-9" />
    <Bars x={92} y={68} w={[24, 16]} gap={7} />
  </>,
  // an envelope with a letter coming out: write to us
  contact: <>
    <rect x="80" y="12" width="52" height="46" rx="4" {...W} />
    <Bars x={90} y={22} w={[32, 26]} />
    <text x="106" y="52" textAnchor="middle" fontSize="16" fontWeight="700" fill={INK} fontFamily="Inter, system-ui, sans-serif">@</text>
    <path {...W} d="M72 40l34 24 34-24v52a6 6 0 0 1-6 6H78a6 6 0 0 1-6-6z" />
    <path {...SOFT} d="M72 92l26-26 8 6 8-6 26 26v0a6 6 0 0 1-6 6H78a6 6 0 0 1-6-6z" />
  </>,
  // a paper dropping into a bin with its lid open: taken down
  removal: <>
    <g transform="translate(66 6) rotate(-18)"><rect width="34" height="44" rx="4" {...W} /><Bars x={7} y={9} w={[20, 16, 20, 12]} gap={7} /></g>
    <g transform="rotate(-14 128 38)"><rect x="98" y="32" width="54" height="7" rx="3.5" {...W} /><rect x="117" y="26" width="16" height="6" rx="3" {...W} /></g>
    <path {...W} d="M100 50h48l-5 48h-38z" />
    <g {...line(INK, 3)} strokeOpacity=".2"><path d="M114 60l1.5 30M124 60v30M134 60l-1.5 30" /></g>
  </>,
  // a stack of papers under a graduation cap: past papers, for students
  about: <>
    <rect x="70" y="72" width="70" height="12" rx="3" {...W} />
    <rect x="74" y="60" width="66" height="12" rx="3" fill="#fff" fillOpacity=".7" />
    <rect x="68" y="84" width="76" height="13" rx="3" {...W} />
    <g {...PALE}><rect x="76" y="77" width="40" height="2.6" rx="1.3" /><rect x="76" y="89" width="48" height="2.6" rx="1.3" /></g>
    <path {...W} d="M84 40v12c0 5 10 9 21 9s21-4 21-9V40l-21 8z" /><path {...SOFT} d="M84 40v12c0 5 10 9 21 9s21-4 21-9V40l-21 8z" />
    <path fill="#fff" d="M105 18l42 15-42 15-42-15z" />
    <path {...line("#fff", 2.2)} d="M141 35v15" /><circle cx="141" cy="52" r="3" fill="#fff" />
  </>,
};

// each drawing's own bounds (x, y, w, h) plus a little room, so CSS can centre every one the same way
const BOX: Record<ArtName, [number, number, number, number]> = {
  about: [63, 18, 84, 79], privacy: [68, 8, 72, 88], terms: [80, 5, 87, 79], refunds: [60, 24, 80, 71],
  shipping: [36, 12, 92, 86], contact: [72, 12, 68, 86], removal: [66, -5, 86, 103],
};
export default function InfoArt({ name }: { name: ArtName }) {
  const [x, y, w, h] = BOX[name], p = 4;
  return <svg className="ia" viewBox={`${x - p} ${y - p} ${w + 2 * p} ${h + 2 * p}`} width={w + 2 * p} height={h + 2 * p} aria-hidden="true" focusable="false">{ART[name]}</svg>;
}
