"use client";
// "You're on Plus": a vector celebration the first time a student is seen with Plus — right after paying, or when they
// come back after paying (the webhook switched it on while they were away). Shown once per purchase (remembered by its
// end date). Confetti and the badge are SVG drawn in Rewind's colours; nothing to download.
import { useEffect, useMemo, useState } from "react";
import { usePlus } from "@/lib/plusClient";
import "./plus-cheer.css";

const KEY = "rw_plus_cheer";
const COLORS = ["#FFD43B", "#2F6BEA", "#9FD0FF", "#FFB020", "#FFFFFF", "#4F8DFF"];
const day = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

// a little seeded random, so the pattern is the same every time (and no layout jumps between renders)
function rng(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
type Bit = { k: number; c: string; x: number; y: number; dx: number; dy: number; r: number; d: number; t: number; s: number };
function bits(): Bit[] {
  const r = rng(7), out: Bit[] = [];
  for (let i = 0; i < 80; i++) { // burst from the badge
    const a = r() * Math.PI * 2, v = 120 + r() * 240;
    out.push({ k: i % 5, c: COLORS[i % COLORS.length], x: 50, y: 36, dx: Math.cos(a) * v, dy: Math.sin(a) * v * 0.8 - 90, r: (r() - .5) * 900, d: r() * 0.18, t: 1.9 + r() * 0.9, s: 0.7 + r() * 0.7 });
  }
  for (let i = 0; i < 36; i++) { // then a light rain from the top
    out.push({ k: (i + 2) % 5, c: COLORS[(i + 3) % COLORS.length], x: r() * 100, y: -4, dx: (r() - .5) * 120, dy: 0, r: (r() - .5) * 720, d: 0.5 + r() * 1.4, t: 2.6 + r() * 1.6, s: 0.6 + r() * 0.6 });
  }
  return out;
}
const Shape = ({ k, c }: { k: number; c: string }) => [
  <rect key="r" x="-6" y="-3" width="12" height="6" rx="1.5" fill={c} />,
  <circle key="c" r="4" fill={c} />,
  <path key="w" d="M-8 0c2-4 4-4 6 0s4 4 6 0 4-4 6 0" fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round" />,
  <path key="s" d="M0-7C1-2 2-1 7 0 2 1 1 2 0 7-1 2-2 1-7 0-2-1-1-2 0-7z" fill={c} />,
  <path key="t" d="M0-6l6 10H-6z" fill={c} />,
][k];

export default function PlusCheer() {
  const plus = usePlus();
  const [show, setShow] = useState<number | null>(null);
  const pieces = useMemo(bits, []);
  useEffect(() => {
    if (!plus) return;
    let seen = 0; try { seen = Number(localStorage.getItem(KEY) || 0); } catch { /* fine */ }
    if (plus.until > seen) setShow(plus.until);
  }, [plus]);
  useEffect(() => {
    if (!show) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k);
  });
  if (!show || !plus) return null;
  function close() { try { localStorage.setItem(KEY, String(show)); } catch { /* fine */ } setShow(null); }

  return (
    <div className="pc" role="dialog" aria-modal="true" aria-labelledby="pc-h" onClick={close}>
      <div className="pc-fx" aria-hidden="true">
        {pieces.map((b, i) => (
          <svg key={i} className="pc-bit" viewBox="-9 -9 18 18" style={{ left: `${b.x}%`, top: `${b.y}%`, "--dx": `${b.dx}px`, "--dy": `${b.dy}px`, "--r": `${b.r}deg`, "--d": `${b.d}s`, "--t": `${b.t}s`, "--s": b.s } as React.CSSProperties}>
            <Shape k={b.k} c={b.c} />
          </svg>
        ))}
      </div>
      <div className="pc-card" onClick={(e) => e.stopPropagation()}>
        <svg className="pc-badge" viewBox="0 0 200 150" aria-hidden="true">
          <defs>
            <linearGradient id="pc-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4F8DFF" /><stop offset="1" stopColor="#1E4FD8" /></linearGradient>
            <radialGradient id="pc-g"><stop offset="0" stopColor="#FFD43B" stopOpacity=".55" /><stop offset="1" stopColor="#FFD43B" stopOpacity="0" /></radialGradient>
          </defs>
          <circle cx="100" cy="76" r="70" fill="url(#pc-g)" className="pc-glow" />
          <g className="pc-rays" stroke="#FFD43B" strokeWidth="5" strokeLinecap="round">
            {Array.from({ length: 12 }, (_, i) => <line key={i} x1="100" y1="16" x2="100" y2="28" transform={`rotate(${i * 30} 100 76)`} />)}
          </g>
          <g className="pc-pop">
            <circle cx="100" cy="76" r="40" fill="url(#pc-b)" />
            <circle cx="100" cy="76" r="40" fill="none" stroke="#FFD43B" strokeWidth="4" />
            <path className="pc-tick" d="M82 77l12 12 24-26" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <path className="pc-sp a" d="M44 40C45 35 46 34 51 33 46 32 45 31 44 26 43 31 42 32 37 33 42 34 43 35 44 40z" fill="#FFD43B" />
          <path className="pc-sp b" d="M158 112c1-5 2-6 7-7-5-1-6-2-7-7-1 5-2 6-7 7 5 1 6 2 7 7z" fill="#9FD0FF" />
          <path className="pc-sp c" d="M160 34c.7-3.5 1.4-4.2 5-5-3.6-.7-4.3-1.4-5-5-.7 3.6-1.4 4.3-5 5 3.6.8 4.3 1.5 5 5z" fill="#2F6BEA" />
        </svg>
        <span className="plus-chip pc-chip">Plus</span>
        <h2 id="pc-h">You&apos;re on Plus!</h2>
        <p>No ads and no daily limits until <b>{day(plus.until)}</b>.</p>
        <a className="pc-go" href="/" onClick={close}>Start studying</a>
        <button type="button" className="pc-x" onClick={close}>Close</button>
      </div>
    </div>
  );
}
