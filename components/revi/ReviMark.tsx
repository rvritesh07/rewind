"use client";
// Revi's mark, drawn in Illustrator (rewind/revi/revi.ai, design/revi/revi-icon-comets.jsx): five soft comets swirling
// backwards — a rewind — each fading into its tail, in Rewind's sky blues, brand blue and sun yellow. While Revi works,
// each comet glows in turn, round the swirl backwards (a soft rewind), instead of anything spinning.
import { useId } from "react";

type G = [x1: number, y1: number, x2: number, y2: number, tf: string, light: string, col: string];
const GR: G[] = [
  [14.4, 12.6, 25.6, 12.6, "", "#d4eaff", "#9fd0ff"],
  [7.36, 17.71, 18.56, 17.71, "", "#b7d2ff", "#5e9bff"],
  [10.05, 25.99, 21.25, 25.99, "translate(-10.34 41.64) rotate(-90)", "#a1bcf6", "#2f6bea"],
  [18.75, 25.99, 29.95, 25.99, "translate(48.7 51.97) rotate(-180)", "#9ab0ed", "#1e4fd8"],
  [21.44, 17.71, 32.64, 17.71, "translate(44.75 -9.32) rotate(90)", "#ffe79e", "#ffc928"],
];
// cx, cy, rx, ry, rotation about its own centre
const EL: [number, number, number, number, number][] = [
  [20, 12.6, 5.6, 2.5, 0], [12.96, 17.71, 5.6, 2.5, -72], [15.65, 25.99, 2.5, 5.6, -54], [24.35, 25.99, 5.6, 2.5, -36], [27.04, 17.71, 2.5, 5.6, -18],
];

export default function ReviMark({ size = 40, mode = "still", tile = true, title }: { size?: number; mode?: "still" | "think"; tile?: boolean; title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={`rv-mark${mode === "think" ? " rv-think" : ""}`} viewBox={tile ? "0 0 40 40" : "6.5 6.5 27 27"} width={size} height={size} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        {GR.map(([x1, y1, x2, y2, tf, a, b], i) => (
          <linearGradient key={i} id={`${id}c${i}`} x1={x1} y1={y1} x2={x2} y2={y2} gradientTransform={tf || undefined} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={a} stopOpacity="0" /><stop offset=".82" stopColor={b} />
          </linearGradient>
        ))}
      </defs>
      {tile && <rect className="rv-tile" x="1.5" y="1.5" width="37" height="37" rx="10.5" />}
      <g className="rv-swirl">
        {EL.map(([cx, cy, rx, ry, r], i) => <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} transform={r ? `rotate(${r} ${cx} ${cy})` : undefined} fill={`url(#${id}c${i})`} />)}
      </g>
    </svg>
  );
}
