"use client";
// A short burst of confetti in the site's colours (sky, blue, sun) — for a moment worth celebrating, like getting Plus.
// One canvas, about two seconds, then it removes itself. Skipped for anyone who asked their device for less motion.
import { useEffect, useRef } from "react";

const COLORS = ["#5AA8FF", "#2F6BEA", "#F5A524", "#FFD43B", "#9FD0FF"];

export default function Confetti({ onDone }: { onDone?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, g = c?.getContext("2d");
    if (!c || !g || matchMedia("(prefers-reduced-motion: reduce)").matches) { onDone?.(); return; }
    const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    c.width = W * dpr; c.height = H * dpr; g.scale(dpr, dpr);
    const bits = Array.from({ length: 140 }, (_, i) => {
      const left = i % 2 === 0, a = (left ? -60 : -120) * (Math.PI / 180) + (Math.random() - .5) * .9, v = 9 + Math.random() * 9;
      return { x: left ? W * .08 : W * .92, y: H * .72, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - .5) * .35,
        w: 6 + Math.random() * 6, h: 4 + Math.random() * 5, col: COLORS[i % COLORS.length] };
    });
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => {
      const k = (t - t0) / 2200; g.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.vy += .32; b.vx *= .985; b.vy *= .985; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        g.save(); g.globalAlpha = Math.max(0, 1 - k * k); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.col;
        g.fillRect(-b.w / 2, -b.h / 2 * Math.abs(Math.cos(b.r * 2)), b.w, b.h * Math.abs(Math.cos(b.r * 2)) + .5); g.restore();
      }
      if (k < 1) raf = requestAnimationFrame(tick); else onDone?.();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [onDone]);
  return <canvas ref={ref} aria-hidden="true" style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", pointerEvents: "none", zIndex: 200 }} />;
}
