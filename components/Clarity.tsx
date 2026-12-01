"use client";
// Microsoft Clarity (how pages get used: heatmaps and anonymous session replays, text masked). It loads only on
// rewindpyq.com, never on the admin pages, and only once the page is idle, so it never slows the first screen.
import { useEffect } from "react";

const ID = "zm2f97eowe";
export default function Clarity() {
  useEffect(() => {
    if (location.hostname !== "rewindpyq.com" || location.pathname.startsWith("/admin")) return;
    const go = () => {
      const w = window as unknown as { clarity?: { q?: unknown[] } & ((...a: unknown[]) => void) };
      if (w.clarity) return;
      const c = function (...a: unknown[]) { (c.q = c.q || []).push(a); } as ((...a: unknown[]) => void) & { q?: unknown[] };
      w.clarity = c;
      const s = document.createElement("script"); s.async = true; s.src = `https://www.clarity.ms/tag/${ID}`; document.head.appendChild(s);
    };
    const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: object) => number }).requestIdleCallback;
    const t = ric ? ric(go, { timeout: 4000 }) : window.setTimeout(go, 2500);
    return () => { if (!ric) clearTimeout(t); };
  }, []);
  return null;
}
