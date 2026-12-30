"use client";
// "You're on Plus": a vector celebration the first time a student is seen with Plus — right after paying, or when they
// come back after paying (the webhook switched it on while they were away). Shown once per purchase (remembered by its
// end date). The student's own photo in the Plus ring, and one burst of SVG confetti in Rewind's colours.
import { useEffect, useMemo, useState } from "react";
import { auth } from "@/lib/authClient";
import { usePlus } from "@/lib/plusClient";
import "./plus-cheer.css";
import { sfx } from "@/lib/sound";

const KEY = "rw_plus_cheer";
const COLORS = ["#FFD43B", "#16181D", "#FFE27A", "#FFB020", "#FFFFFF", "#3A3115"];
const day = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

// a little seeded random, so the pattern is the same every time (and no layout jumps between renders)
function rng(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
type Bit = { k: number; c: string; x: number; y: number; dx: number; dy: number; r: number; d: number; t: number; s: number };
function bits(): Bit[] {
  const r = rng(7), out: Bit[] = [];
  for (let i = 0; i < 80; i++) { // burst from the badge
    const a = r() * Math.PI * 2, v = 120 + r() * 240;
    out.push({ k: i % 4, c: COLORS[i % COLORS.length], x: 50, y: 36, dx: Math.cos(a) * v, dy: Math.sin(a) * v * 0.8 - 90, r: (r() - .5) * 900, d: r() * 0.18, t: 1.9 + r() * 0.9, s: 0.7 + r() * 0.7 });
  }
  return out;
}
const Shape = ({ k, c }: { k: number; c: string }) => [
  <rect key="r" x="-6" y="-3" width="12" height="6" rx="1.5" fill={c} />,
  <circle key="c" r="4" fill={c} />,
  <path key="w" d="M-8 0c2-4 4-4 6 0s4 4 6 0 4-4 6 0" fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round" />,
  <path key="t" d="M0-6l6 10H-6z" fill={c} />,
][k];

export default function PlusCheer() {
  const plus = usePlus();
  const [show, setShow] = useState<number | null>(null);
  const pieces = useMemo(bits, []);
  const [me, setMe] = useState<{ pic?: string; ini: string } | null>(null);
  useEffect(() => {
    if (!show) return;
    void auth.getSession().then(({ data }) => {
      const u = data.session?.user; const name = (u?.user_metadata?.full_name as string | undefined) || u?.email || "";
      setMe({ pic: u?.user_metadata?.avatar_url as string | undefined, ini: (name.trim()[0] || "R").toUpperCase() });
    });
  }, [show]);
  useEffect(() => {
    if (!plus) return;
    let seen = 0; try { seen = Number(localStorage.getItem(KEY) || 0); } catch { /* fine */ }
    if (plus.until > seen) { setShow(plus.until); sfx("plus"); }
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
        <span className="pc-me" aria-hidden="true">
          <span className="pc-ring" />
          <span className="pc-pic">{me?.pic ? <img src={me.pic} alt="" referrerPolicy="no-referrer" /> : me?.ini}</span>
          <svg className="pc-ok" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#16181D" stroke="#fff" strokeWidth="2" /><path className="pc-tick" d="M7.5 12.3l3 3 6-6.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <span className="plus-chip pc-chip">Plus</span>
        <h2 id="pc-h">Thank you for supporting Rewind!</h2>
        <p>You&apos;re helping keep it free for everyone. As our thank-you, no daily limits until <b>{day(plus.until)}</b>.</p>
        <a className="pc-go" href="/" onClick={close}>Start studying</a>
        <button type="button" className="pc-x" onClick={close}>Close</button>
      </div>
    </div>
  );
}
