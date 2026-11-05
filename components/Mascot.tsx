// Rewind mascot: a question paper that gently bobs, waves and blinks. Decorative only (not clickable).
// Used on the home hero (desktop), the upload page and empty states — nowhere else.
export default function Mascot({ className = "" }: { className?: string }) {
  return (
    <svg className={`mascot ${className}`} viewBox="0 0 400 470" aria-hidden="true" focusable="false">
      <ellipse className="m-shadow" cx="200" cy="452" rx="128" ry="14" fill="#C9DDF2" />
      <g className="m-bob">
        <path d="M152 412v36M248 412v36" stroke="#0E2240" strokeWidth="8" strokeLinecap="round" />
        <path d="M84 282c-36 10-54 38-50 64" fill="none" stroke="#0E2240" strokeWidth="7" strokeLinecap="round" /><circle cx="34" cy="354" r="13" fill="#fff" stroke="#0E2240" strokeWidth="6" />
        <path d="M100 50h170l52 52v300a18 18 0 0 1-18 18H100a18 18 0 0 1-18-18V68a18 18 0 0 1 18-18z" fill="#fff" stroke="#0E2240" strokeWidth="7" strokeLinejoin="round" />
        <path d="M270 50v52h52" fill="#E8F1FC" stroke="#0E2240" strokeWidth="7" strokeLinejoin="round" />
        <g className="m-eyes"><circle cx="165" cy="190" r="15" fill="#0E2240" /><circle cx="245" cy="190" r="15" fill="#0E2240" /><circle cx="170" cy="184" r="5" fill="#fff" /><circle cx="250" cy="184" r="5" fill="#fff" /></g>
        <ellipse cx="138" cy="230" rx="17" ry="10" fill="#FFC2CC" /><ellipse cx="272" cy="230" rx="17" ry="10" fill="#FFC2CC" />
        <path d="M180 238c14 18 38 18 52 0" fill="none" stroke="#0E2240" strokeWidth="7" strokeLinecap="round" />
        <rect x="130" y="300" width="150" height="11" rx="5.5" fill="#DCE8F5" /><rect x="130" y="328" width="112" height="11" rx="5.5" fill="#DCE8F5" /><rect x="130" y="356" width="138" height="11" rx="5.5" fill="#DCE8F5" />
        <g className="m-arm"><path d="M320 272c36-16 56-52 52-84" fill="none" stroke="#0E2240" strokeWidth="7" strokeLinecap="round" /><circle cx="372" cy="180" r="13" fill="#fff" stroke="#0E2240" strokeWidth="6" /></g>
      </g>
    </svg>
  );
}
