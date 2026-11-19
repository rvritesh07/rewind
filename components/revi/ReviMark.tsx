// Revi's mark, drawn in Illustrator (rewind/revi/revi.ai): a speech bubble shaped like a cassette — the two tape reels
// are its eyes, the tape between them its smile. "think" spins the reels; "idle" makes it blink now and then.
export default function ReviMark({ size = 40, mode = "still", title }: { size?: number; mode?: "still" | "idle" | "think"; title?: string }) {
  const reel = (cx: number, side: string) => (
    <g className={`rv-reel rv-${side}`}>
      <circle cx={cx} cy="27.5" r="9.5" fill="#ffd43b" />
      <rect x={cx - 1.15} y="21.8" width="2.3" height="2.8" rx=".8" fill="#16181d" />
      <rect x={cx - 1.15} y="21.8" width="2.3" height="2.8" rx=".8" fill="#16181d" transform={`rotate(120 ${cx} 27.5)`} />
      <rect x={cx - 1.15} y="21.8" width="2.3" height="2.8" rx=".8" fill="#16181d" transform={`rotate(240 ${cx} 27.5)`} />
      <circle cx={cx} cy="27.5" r="3.6" fill="#16181d" />
      <circle cx={cx} cy="27.5" r="1.3" fill="#ffd43b" />
    </g>
  );
  return (
    <svg className={`rv-mark rv-${mode}`} viewBox="0 0 64 64" width={size} height={size} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path className="rv-body" d="M47,7h-30c-7.15,0-13,5.85-13,13v17c0,4.81,2.66,9.03,6.57,11.28l-1.07,10.72,16.58-9h20.92c7.15,0,13-5.85,13-13v-17C60,12.85,54.15,7,47,7Z" fill="#16181d" />
      {reel(22, "l")}{reel(42, "r")}
      <path className="rv-tape" d="M20,40.5c6,5,18,5,24,0" fill="none" stroke="#ffd43b" strokeLinecap="round" strokeWidth="2.5" />
    </svg>
  );
}
