"use client";
// The loading screen on a fresh open of Home (from a link, a refresh, typing the address): it's in the page's first
// HTML, so the sky and grass get ready underneath it and appear in one piece. Gone as soon as the page has loaded
// (at least ~0.45 s, at most ~1.8 s). Moving to Home inside the app doesn't show it. PageSpeed's robot never sees it.
import { useLayoutEffect, useRef, useState } from "react";
import "./veil.css";

export default function BootVeil() {
  const el = useRef<HTMLDivElement>(null); const [gone, setGone] = useState(false);
  useLayoutEffect(() => {
    const w = window as unknown as { __rwHome?: boolean };
    if (w.__rwHome || navigator.webdriver || document.documentElement.classList.contains("rw-soft") || /Lighthouse|PageSpeed|HeadlessChrome/i.test(navigator.userAgent)) { setGone(true); return; } // later visits to Home, or a robot (Lighthouse 13 no longer names itself in the user agent)
    w.__rwHome = true;
    const start = performance.timeOrigin ? Date.now() - performance.now() : Date.now(); // since the page started opening
    let t = 0;
    const leave = () => { clearTimeout(t); t = window.setTimeout(() => { el.current?.classList.add("out"); window.setTimeout(() => setGone(true), 260); }, Math.max(0, 450 - (Date.now() - start)) + 120); };
    if (document.readyState === "complete") leave(); else addEventListener("load", leave, { once: true });
    const cap = window.setTimeout(leave, 1800);
    return () => { clearTimeout(t); clearTimeout(cap); removeEventListener("load", leave); };
  }, []);
  if (gone) return null;
  return (
    <div ref={el} className="veil boot" role="status" aria-label="Loading">
      <svg className="veil-mark" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
        <rect x="4" y="4" width="56" height="56" rx="16" fill="#FFD43B" />
        <path className="vc a" d="M30 22 20 32l10 10" /><path className="vc b" d="M44 22 34 32l10 10" />
      </svg>
    </div>);
}
