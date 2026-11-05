// The Rewind mascot cheering: both arms up, a little hop, confetti. Decorative only (not clickable).
// Used on the leaderboard banner and page.
const CONF = [
  [40, "#1F6FD6", 0], [86, "#FFD23F", 0.5], [130, "#12B76A", 1.1], [276, "#F26B8A", 0.3], [322, "#1F6FD6", 0.9], [360, "#FFD23F", 1.5],
  [60, "#F26B8A", 1.8], [300, "#12B76A", 2.1], [200, "#FFD23F", 2.5], [170, "#1F6FD6", 1.3],
] as const;
export default function MascotCheer({ className = "" }: { className?: string }) {
  return (
    <svg className={`mascot cheer ${className}`} viewBox="0 0 400 470" aria-hidden="true" focusable="false">
      <g className="m-conf">{CONF.map(([x, c, d], i) => <rect key={i} x={x} y="-20" width="12" height="18" rx="3" fill={c} style={{ animationDelay: `${d}s` }} />)}</g>
      <ellipse className="m-shadow" cx="200" cy="452" rx="128" ry="14" fill="#C9DDF2" />
      <g className="m-jump">
        <path d="M152 412v36M248 412v36" stroke="#0E2240" strokeWidth="8" strokeLinecap="round" />
        <g className="m-al"><path d="M84 262c-34-16-52-52-48-86" fill="none" stroke="#0E2240" strokeWidth="7" strokeLinecap="round" /><circle cx="36" cy="168" r="13" fill="#fff" stroke="#0E2240" strokeWidth="6" /></g>
        <g className="m-ar"><path d="M320 262c34-16 52-52 48-86" fill="none" stroke="#0E2240" strokeWidth="7" strokeLinecap="round" /><circle cx="368" cy="168" r="13" fill="#fff" stroke="#0E2240" strokeWidth="6" /></g>
        <path d="M100 50h170l52 52v300a18 18 0 0 1-18 18H100a18 18 0 0 1-18-18V68a18 18 0 0 1 18-18z" fill="#fff" stroke="#0E2240" strokeWidth="7" strokeLinejoin="round" />
        <path d="M270 50v52h52" fill="#E8F1FC" stroke="#0E2240" strokeWidth="7" strokeLinejoin="round" />
        <path d="M150 192q15-18 30 0M230 192q15-18 30 0" fill="none" stroke="#0E2240" strokeWidth="8" strokeLinecap="round" />
        <ellipse cx="138" cy="226" rx="17" ry="10" fill="#FFC2CC" /><ellipse cx="272" cy="226" rx="17" ry="10" fill="#FFC2CC" />
        <path d="M172 228h66c0 26-14 40-33 40s-33-14-33-40z" fill="#0E2240" /><path d="M186 254c10 8 28 8 38 0" fill="none" stroke="#F26B8A" strokeWidth="7" strokeLinecap="round" />
        <rect x="130" y="300" width="150" height="11" rx="5.5" fill="#DCE8F5" /><rect x="130" y="328" width="112" height="11" rx="5.5" fill="#DCE8F5" /><rect x="130" y="356" width="138" height="11" rx="5.5" fill="#DCE8F5" />
      </g>
    </svg>
  );
}
