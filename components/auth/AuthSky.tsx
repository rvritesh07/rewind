"use client";
// The sign-in page's left side on wide screens: Rewind's home sky, alive — clouds drifting slowly (CSS) and the
// wind-blown meadow (the same script as the home page), following the time of day like the rest of the site.
import { useEffect, useRef } from "react";

type Ctl = { start: () => void; stop: () => void; resize: () => void; setMode?: (m: string) => void };
type W = Window & { RewindMeadow?: (c: HTMLCanvasElement, o: object) => Ctl | null };
const GRASS_JS = "/sky/meadow.js?v=3";
const load = () => new Promise<void>((ok, bad) => {
  if ((window as W).RewindMeadow) return ok();
  const old = document.querySelector<HTMLScriptElement>(`script[data-sky="${GRASS_JS}"]`);
  if (old) { old.addEventListener("load", () => ok()); old.addEventListener("error", () => bad()); return; }
  const s = document.createElement("script"); s.src = GRASS_JS; s.async = true; s.dataset.sky = GRASS_JS; s.onload = () => ok(); s.onerror = () => bad(); document.head.appendChild(s);
});
const PROFILE = (u: number) => 0.34 - 0.10 * Math.sin(u * Math.PI * 1.1 + 0.4) - 0.04 * Math.sin(u * 5.7 + 1.1);

export default function AuthSky({ lang }: { lang: string }) {
  const grass = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = grass.current; if (!c || !matchMedia("(min-width: 860px)").matches) return; // phones never load it
    let m: Ctl | null = null, gone = false;
    const mode = () => document.documentElement.dataset.sky || "day";
    const vis = () => { if (!m) return; document.hidden ? m.stop() : m.start(); };
    const pick = () => m?.setMode?.(mode());
    load().then(() => {
      if (gone || !c.clientWidth) return;
      try { m = (window as W).RewindMeadow?.(c, { profile: PROFILE, max: 3200, sparse: 9, blade: 0.85 }) || null; } catch { m = null; }
      if (!m) return; pick(); c.classList.add("on");
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) m.start();
      document.addEventListener("visibilitychange", vis); addEventListener("rw-sky", pick);
    }).catch(() => { /* the painted meadow stays */ });
    let rt = 0; const onResize = () => { clearTimeout(rt); rt = window.setTimeout(() => m?.resize(), 200); }; addEventListener("resize", onResize);
    return () => { gone = true; m?.stop(); document.removeEventListener("visibilitychange", vis); removeEventListener("rw-sky", pick); removeEventListener("resize", onResize); };
  }, []);
  return (
    <aside className="si-art" aria-hidden>
      <span className="si-pan" />
      <span className="si-meadow" />
      <canvas ref={grass} className="si-grass" />
      <div className="si-art-in">
        <span className="si-logo"><svg viewBox="0 0 40 40" width="40" height="40"><rect x="5.5" y="5.5" width="32" height="32" rx="9" fill="#16181D" /><rect x="2" y="2" width="32" height="32" rx="9" fill="#FFD43B" stroke="#16181D" strokeWidth="2.6" /><path d="M17.5 12 11.5 18l6 6M25.5 12l-6 6 6 6" fill="none" stroke="#16181D" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
        <p className="si-art-t">{lang === "hi" ? "पिछले सालों के पेपर — मुफ़्त, हमेशा।" : "Past papers. Free, forever."}</p>
      </div>
    </aside>
  );
}
