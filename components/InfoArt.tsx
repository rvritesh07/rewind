// Small flat illustrations for the info pages, in Rewind's colours: sky blue, sun yellow, white and the navy ink.
// Pure SVG (no images to load); they float gently in the page's sky header.
export type ArtName = "about" | "privacy" | "terms" | "refunds" | "shipping" | "contact" | "removal";

const INK = "#0E1A3A", SUN = "#FFD43B", SKY = "#9FD0FF", BLUE = "#2F6BEA", W = "#FFFFFF";
const s = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

const Cloud = ({ x, y, k = 1, o = 0.9 }: { x: number; y: number; k?: number; o?: number }) => (
  <path transform={`translate(${x} ${y}) scale(${k})`} opacity={o} fill={W}
    d="M10 22a10 10 0 0 1 2-19.8A13 13 0 0 1 37 4a9 9 0 0 1 11 9 9 9 0 0 1-1 18H12a10 10 0 0 1-2-9z" />
);
const Spark = ({ x, y, k = 1, c = SUN }: { x: number; y: number; k?: number; c?: string }) => (
  <path transform={`translate(${x} ${y}) scale(${k})`} fill={c} d="M0-9C1-3 3-1 9 0 3 1 1 3 0 9-1 3-3 1-9 0-3-1-1-3 0-9z" />
);

const ART: Record<ArtName, React.ReactNode> = {
  privacy: <>
    <path {...s} fill={W} d="M80 18l38 14v28c0 26-17 44-38 52-21-8-38-26-38-52V32z" />
    <path fill={SKY} d="M80 30l26 10v20c0 18-11 31-26 37z" opacity=".55" />
    <rect {...s} fill={SUN} x="64" y="58" width="32" height="26" rx="6" />
    <path {...s} fill="none" d="M70 58v-6a10 10 0 0 1 20 0v6" />
    <circle cx="80" cy="69" r="3.5" fill={INK} /><path {...s} d="M80 72v5" />
  </>,
  terms: <>
    <rect {...s} fill={W} x="46" y="16" width="62" height="84" rx="8" transform="rotate(-6 77 58)" />
    <g {...s} fill="none" transform="rotate(-6 77 58)"><path d="M58 36h38M58 48h38M58 60h26M58 72h32" /></g>
    <circle {...s} fill={SUN} cx="106" cy="92" r="17" />
    <path {...s} fill="none" d="M98 92l6 6 10-12" />
  </>,
  refunds: <>
    <circle {...s} fill={SUN} cx="76" cy="64" r="34" />
    <circle cx="76" cy="64" r="25" fill="none" stroke={INK} strokeWidth="2" opacity=".35" />
    <text x="76" y="78" textAnchor="middle" fontSize="40" fontWeight="800" fill={INK} fontFamily="system-ui, sans-serif">₹</text>
    <path stroke={BLUE} strokeWidth="5" strokeLinecap="round" fill="none" d="M120 46a48 48 0 0 1-12 54" />
    <path fill={BLUE} d="M98 100l14 6-2-15z" />
  </>,
  shipping: <>
    <path {...s} fill={W} d="M44 82a18 18 0 0 1 4-35 24 24 0 0 1 46-6 17 17 0 0 1 22 16 15 15 0 0 1-2 30H48z" />
    <path {...s} fill={SUN} d="M84 50L66 78h14l-6 22 22-32H82z" />
  </>,
  contact: <>
    <path stroke={BLUE} strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" fill="none" d="M26 104c18-4 26-14 30-26" />
    <path {...s} fill={W} d="M40 66l84-40-24 78-22-20z" />
    <path {...s} fill={SKY} d="M78 84l46-58-58 50z" />
    <path {...s} fill="none" d="M78 84l-6 22 12-14" />
  </>,
  removal: <>
    <rect {...s} fill={W} x="44" y="18" width="62" height="84" rx="8" />
    <g {...s} fill="none"><path d="M56 38h38M56 50h38M56 62h24" /></g>
    <circle {...s} fill={SUN} cx="104" cy="90" r="17" />
    <path {...s} d="M96 90h16" />
  </>,
  about: <>
    <path {...s} fill={W} d="M80 40c-14-10-30-12-44-8v62c14-4 30-2 44 8z" />
    <path {...s} fill={W} d="M80 40c14-10 30-12 44-8v62c-14-4-30-2-44 8z" />
    <path {...s} fill="none" d="M80 40v62" />
    <g {...s} fill="none" opacity=".5"><path d="M46 48c9-2 18-1 26 3M46 60c9-2 18-1 26 3M88 51c8-4 17-5 26-3M88 63c8-4 17-5 26-3" /></g>
  </>,
};

export default function InfoArt({ name }: { name: ArtName }) {
  return (
    <svg className="ia" viewBox="0 0 160 124" aria-hidden="true" focusable="false">
      <Cloud x={2} y={78} k={0.9} o={0.75} /><Cloud x={110} y={6} k={0.7} o={0.6} />
      <g className="ia-main">{ART[name]}</g>
      <Spark x={30} y={30} k={0.9} /><Spark x={136} y={70} k={0.6} c={W} /><Spark x={128} y={112} k={0.5} />
    </svg>
  );
}
