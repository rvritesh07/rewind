"use client";
// The fine dot texture on the yellow hero panel and the dark footer panel: a static 8×8 ordered dither, densest in one
// soft bloom (by default just below the panel's foot, where the hero's covers rise) over a thin even base. Drawn once per size (no animation), in the canvas's own CSS colour, so it is one hue, never a gradient.
import { useEffect, useRef } from "react";

const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];

type Shape = { base?: number; bloom?: number; bx?: number; by?: number; sx?: number; sy?: number };
export default function Dither({ base = 0.06, bloom = 0.62, bx = 0.5, by = 1.02, sx = 0.6, sy = 0.26 }: Shape) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, box = cv?.parentElement; if (!cv || !box) return;
    const draw = () => {
      const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      const c = cv.getContext("2d"); if (!c) return;
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.fillStyle = getComputedStyle(cv).color;
      const cell = 4, dot = 1.5;
      for (let y = 0, j = 0; y < h; y += cell, j++) {
        const dy = (y / h - by) / sy;
        for (let x = 0, i = 0; x < w; x += cell, i++) {
          const dx = (x / w - bx) / sx, n = (((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1) + 1) % 1;
          if (base + bloom * Math.exp(-(dx * dx + dy * dy)) + (n - 0.5) * 0.09 > (BAYER[(j & 7) * 8 + (i & 7)] + 0.5) / 64) c.fillRect(x + 1.25, y + 1.25, dot, dot);
        }
      }
    };
    const ro = new ResizeObserver(draw); ro.observe(box);
    window.addEventListener("rw-sky", draw); // the look changed (lib/theme.ts), so the dots' colour may have
    // a phone short of memory can drop the canvas (often after the app was in the background): Chrome then paints it white
    // with a sad face over the whole panel. Hide it until it can be drawn again; the panel's own colour stays.
    const lost = () => { cv.style.visibility = "hidden"; }, back = () => { draw(); cv.style.visibility = ""; };
    cv.addEventListener("contextlost", lost); cv.addEventListener("contextrestored", back);
    return () => { ro.disconnect(); window.removeEventListener("rw-sky", draw); cv.removeEventListener("contextlost", lost); cv.removeEventListener("contextrestored", back); };
  }, [base, bloom, bx, by, sx, sy]);
  return <canvas ref={ref} className="rw-dither" aria-hidden="true" />;
}
