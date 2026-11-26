"use client";
// Home hero scene: the painted sky drifting slowly (CSS only, so it is there and moving from the first frame) and the
// wind-driven meadow, whose script loads after first paint and takes over from the identical painted grass.
import { useEffect, useRef, useState } from "react";

type Ctl = { start: () => void; stop: () => void; resize: () => void; setMode?: (m: string) => void; wind?: (x: number) => number };
type W = Window & { RewindSky?: (c: HTMLCanvasElement, o: object) => Ctl | null; RewindMeadow?: (c: HTMLCanvasElement, o: object) => Ctl | null };

const load = (src: string) => new Promise<void>((ok, bad) => {
  if (document.querySelector(`script[data-sky="${src}"]`)) return ok();
  const s = document.createElement("script"); s.src = src; s.async = true; s.dataset.sky = src; s.onload = () => ok(); s.onerror = () => bad(); document.head.appendChild(s);
});
// set by lib/theme (phone dark mode → night; otherwise day → dusk → night by the clock; or "always dark")
export const skyMode = () => document.documentElement.dataset.sky || "day";
const PROF: Record<string, (u: number) => number> = {
  hill: (u) => 0.30 - 0.12 * Math.sin(u * Math.PI * 1.05 + 0.25) - 0.045 * Math.sin(u * 6.1 + 1.3),
  soft: (u) => 0.22 - 0.07 * Math.sin(u * Math.PI * 1.2 + 0.6) - 0.03 * Math.sin(u * 5.3),
  fringe: (u) => 0.35 + 0.08 * Math.sin(u * 9),
  bokeh: (u) => 0.97 - 0.02 * Math.sin(u * 7),
};

const GRASS_JS = "/sky/meadow.js?v=3";
const GRASS_NOW = `(function(){try{var c=document.getElementById("rw-hero-grass"),d=document.documentElement;if(!c||!window.RewindMeadow||c.clientWidth<2)return;
var small=innerWidth<700,P=function(u){return 0.30-0.12*Math.sin(u*Math.PI*1.05+0.25)-0.045*Math.sin(u*6.1+1.3)};
var m=RewindMeadow(c,{profile:P,max:small?7000:14000,sparse:small?10:11,blade:small?0.85:1});if(!m)return;
m.setMode&&m.setMode(d.dataset.sky||"day");window.__rwGrass={m:m,c:c};d.classList.add("rw-grass");
var p=false;try{p=localStorage.getItem("rw-sky-paused")==="1"}catch(e){}if(p)d.classList.add("sky-paused");
if(!p&&!matchMedia("(prefers-reduced-motion: reduce)").matches)m.start()}catch(e){}})();`;

export default function SkyScene() {
  const root = useRef<HTMLDivElement>(null);
  // the sky and the meadow keep moving (Rewind's look), with a pause button for anyone who wants it still (WCAG 2.2.2);
  // the choice is remembered on this device. With "reduce motion" on, nothing moves and the button isn't needed.
  const [paused, setPaused] = useState(false); const [canMove, setCanMove] = useState(false); const [hi, setHi] = useState(false);
  const pausedRef = useRef(false); const recheck = useRef<() => void>(() => {});
  const toggle = () => { const v = !pausedRef.current; pausedRef.current = v; setPaused(v); document.documentElement.classList.toggle("sky-paused", v);
    try { localStorage.setItem("rw-sky-paused", v ? "1" : "0"); } catch { /* private mode */ } recheck.current(); };
  useEffect(() => {
    const home = root.current?.closest(".sky-home") as HTMLElement | null; if (!home) return;
    const setMode = () => { home.dataset.sky = skyMode(); return home.dataset.sky; };
    // header floats clear over the sky until the hero scrolls away
    const html = document.documentElement; html.classList.add("sky-home-on");
    const heroEl = home.querySelector(".sky-hero") as HTMLElement;
    const top = () => { const k = Math.min(1, Math.max(0, scrollY / 140)); html.style.setProperty("--hdr", k.toFixed(3)); html.classList.toggle("sky-top", k < 0.45 && heroEl.getBoundingClientRect().bottom > 140); };
    top(); addEventListener("scroll", top, { passive: true });
    let mode = setMode();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, small = innerWidth < 700;
    try { pausedRef.current = localStorage.getItem("rw-sky-paused") === "1"; } catch { /* private mode */ }
    setPaused(pausedRef.current); setCanMove(!reduce); setHi(html.lang === "hi"); html.classList.toggle("sky-paused", pausedRef.current);
    let gone = false; const ctls: { c: Ctl; el: Element; fixed?: string }[] = []; const sky = null as Ctl | null;
    const cleanup: (() => void)[] = [];
    // The scene is there from the first frame: the painted sky (slowly drifting, pure CSS) and the painted grass.
    // Only the grass has a live version, and it looks the same as the painting, so it simply takes over softly.
    (async () => {
      if (!(window as W).RewindMeadow) { try { await load(GRASS_JS); } catch { return; } }
      if (gone) return; const w = window as W; const hero = home.querySelector(".sky-hero") as HTMLElement;
      home.querySelectorAll<HTMLCanvasElement>("canvas.sky-meadow").forEach((c) => {
        if (c.clientWidth < 2) return;
        const pre = (window as W & { __rwGrass?: { m: Ctl; c: HTMLCanvasElement } }).__rwGrass;
        if (pre && pre.c === c) { ctls.push({ c: pre.m, el: c }); return; }   // already drawn while the page was loading
        const fringe = c.classList.contains("fringe"), bokeh = c.classList.contains("sky-bokeh");
        const press = undefined;
        const o = bokeh ? { noGround: true, profile: PROF.bokeh, max: small ? 14 : 26, sparse: 1, blade: small ? 2.6 : 3.4, shade: 1.15, wind: 2.6 }
          : fringe ? { noGround: true, press, profile: PROF.fringe, max: 140, sparse: 9, blade: 0.32, shade: 0.75, wind: 2.2 }
          : { press, profile: PROF[c.dataset.profile || "hill"], max: small ? 7000 : 14000, sparse: small ? 10 : 11, blade: c.dataset.profile === "hill" ? (small ? 0.85 : 1) : 0.8 };
        try { const m = w.RewindMeadow?.(c, o); if (m) { const fixed = c.dataset.mode; m.setMode?.(fixed && mode !== "night" ? fixed : mode); ctls.push({ c: m, el: c, fixed }); } } catch { /* the static fallback stays */ }
      });
      if (ctls.some((x) => (x.el as HTMLElement).classList.contains("hero-meadow"))) html.classList.add("rw-grass");   // only when the live grass really drew; else the painted grass stays
      if (reduce) return;
      const check = () => {
        ctls.forEach(({ c, el }) => { const r = el.getBoundingClientRect(); (!pausedRef.current && !document.hidden && r.bottom > 0 && r.top < innerHeight && r.width > 0) ? c.start() : c.stop(); });
        const hr = hero.getBoundingClientRect(), hv = !document.hidden && hr.bottom > 0;
        if (sky) hv ? sky.start() : sky.stop();
      };
      recheck.current = check;
      let rt = 0; const onResize = () => { clearTimeout(rt); rt = window.setTimeout(() => { sky?.resize(); ctls.forEach((x) => x.c.resize()); check(); }, 200); };
      addEventListener("scroll", check, { passive: true }); document.addEventListener("visibilitychange", check); addEventListener("resize", onResize); check();
      cleanup.push(() => { removeEventListener("scroll", check); document.removeEventListener("visibilitychange", check); removeEventListener("resize", onResize); });
    })();
    const mo = new MutationObserver(() => { mode = setMode(); sky?.setMode?.(mode); ctls.forEach(({ c, fixed }) => c.setMode?.(fixed && mode !== "night" ? fixed : mode)); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const onPick = () => { mode = setMode(); sky?.setMode?.(mode); ctls.forEach(({ c, fixed }) => c.setMode?.(fixed && mode !== "night" ? fixed : mode)); };
    addEventListener("rw-sky", onPick);
    const tick = window.setInterval(onPick, 5 * 60 * 1000);   // auto mode moves from day to dusk to night while the page is open
    return () => { gone = true; removeEventListener("rw-sky", onPick); clearInterval(tick); removeEventListener("scroll", top); html.classList.remove("sky-top", "sky-home-on", "rw-grass", "sky-paused"); (window as W & { __rwGrass?: unknown }).__rwGrass = undefined; html.style.removeProperty("--hdr"); mo.disconnect(); cleanup.forEach((f) => f()); sky?.stop(); ctls.forEach((x) => x.c.stop()); };
  }, []);
  return (<>
    <div ref={root} className="sky-scene" aria-hidden="true">
      <div className="sky-pan" />
      <canvas id="rw-hero-grass" className="sky-meadow hero-meadow" data-profile="hill" />
      {/* Draw the grass right here, while the page is still loading, so the first frame already has it — no painted
          stand-in that gets swapped. On a repeat visit the script comes from the phone's own storage. */}
      <script src={GRASS_JS} />
      <script dangerouslySetInnerHTML={{ __html: GRASS_NOW }} />
      <div className="meadow-still" />
    </div>
    {canMove && <button type="button" className="sky-pause" aria-pressed={paused} onClick={toggle}
      aria-label={hi ? (paused ? "आसमान का एनिमेशन चलाएँ" : "आसमान का एनिमेशन रोकें") : (paused ? "Play the sky animation" : "Pause the sky animation")} title={hi ? (paused ? "चलाएँ" : "रोकें") : (paused ? "Play" : "Pause")}>
      {paused ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>
        : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" /></svg>}
    </button>}
  </>);
}
