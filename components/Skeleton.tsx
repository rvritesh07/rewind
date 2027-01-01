import "./hero.css";
// Page-shaped placeholders shown while a page loads (each route's loading.tsx): the page's own outline instead of a
// spinner, so the screen doesn't jump when the real page arrives. Colours follow the theme (light and dark).
const B = ({ w, h = 14, r = 8, style }: { w?: number | string; h?: number; r?: number; style?: React.CSSProperties }) =>
  <span className="skl" style={{ width: w ?? "100%", height: h, borderRadius: r, ...style }} />;

export function Title({ sub = true }: { sub?: boolean }) {
  return <div className="skl-top"><B w={260} h={30} r={10} />{sub && <B w="min(420px, 80%)" h={14} style={{ marginTop: 12 }} />}</div>;
}
/** A grid of plain cards (two short lines each). */
export function CardGrid({ n = 6, tall = false, min = 240 }: { n?: number; tall?: boolean; min?: number }) {
  return (
    <div className="skl-grid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))` }}>
      {Array.from({ length: n }, (_, i) => <div key={i} className="skl-card">{tall && <B h={120} r={10} />}<B w="70%" h={15} /><B w="45%" h={12} /></div>)}
    </div>);
}
/** A list of rows inside one card (leaderboard, account). */
export function Rows({ n = 6 }: { n?: number }) {
  return <div className="skl-rows">{Array.from({ length: n }, (_, i) => <div key={i}><B w={32} h={32} r={999} /><B w={`${55 - (i % 3) * 10}%`} h={14} /><B w={40} h={14} style={{ marginLeft: "auto" }} /></div>)}</div>;
}
export function Page({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  return <main className={`wrap skl-page${narrow ? " narrow" : ""}`} role="status" aria-busy="true" aria-label="Loading">{children}</main>;
}
export { B as Bar };
/** The yellow opening (components/Hero), still empty. */
export const HeroHold = () => <div className="hx hx-hold" />;
