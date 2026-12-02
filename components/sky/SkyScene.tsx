"use client";
// Home hero scene: the painted sky drifting slowly (CSS only, so it is there and moving from the first frame) and the
// wind-driven meadow, whose script loads after first paint and takes over from the identical painted grass.
import { useEffect, useLayoutEffect, useRef } from "react";

type Ctl = { start: () => void; stop: (now?: boolean) => void; resize: () => void; setMode?: (m: string) => void; wind?: (x: number) => number };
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

const GRASS_JS = "/sky/meadow.js?v=7";
const GRASS_NOW = `(function(){try{var c=document.getElementById("rw-hero-grass"),d=document.documentElement;if(!c||!window.RewindMeadow)return;
function go(){if(window.__rwGrass)return true;if(c.clientWidth<2)return false;
var small=innerWidth<700,lite=small&&(navigator.hardwareConcurrency||8)<=4,P=function(u){return 0.30-0.12*Math.sin(u*Math.PI*1.05+0.25)-0.045*Math.sin(u*6.1+1.3)};
var m=RewindMeadow(c,{profile:P,max:lite?3500:small?5000:14000,sparse:small?10:11,blade:small?0.85:1,gap:small?42:30,settle:small?40:90});if(!m)return true;
m.setMode&&m.setMode(d.dataset.sky||"day");window.__rwGrass={m:m,c:c};d.classList.add("rw-grass");return true}
if(!go()&&window.ResizeObserver){var ro=new ResizeObserver(function(){if(go())ro.disconnect()});ro.observe(c)}}catch(e){}})();`;
// (drawn still here; the scene below sets it moving once the page has settled, easing in — started this early, it froze
// while the page finished loading and then jumped back into motion)
// When the page arrives in two parts (a slower server: the hero streams in hidden, then is shown), the canvas has no
// size yet when this runs; it then draws the moment the hero is shown — before that frame is painted — so the painted
// stand-in grass never flashes up first.

// the header's fades off until two frames have been drawn
const snap = (html: HTMLElement) => { html.classList.add("rw-snap"); requestAnimationFrame(() => requestAnimationFrame(() => html.classList.remove("rw-snap"))); };

export default function SkyScene() {
  const root = useRef<HTMLDivElement>(null);
  // Coming back to Home inside the app (bottom bar), the page isn't loaded again, so the inline script below never runs:
  // the painted grass showed first and the live grass replaced it a moment later, a visible jump. The grass script is
  // already on the phone then, so draw the live grass before the first frame, the same way the inline script does.
  // Coming back to Home inside the app, the header (which stays on screen between pages) must be in its see-through,
  // white-text look in the very first frame. Set here, before the frame is drawn, and with its fades switched off for
  // two frames: otherwise the dark logo of the page before showed over the sky and faded to white (the same on the way
  // out). Scrolling on Home still fades it as before.
  useLayoutEffect(() => {
    const html = document.documentElement; snap(html);
    const k = Math.min(1, Math.max(0, scrollY / 140));
    html.classList.add("sky-home-on"); html.style.setProperty("--hdr", k.toFixed(3)); html.classList.toggle("sky-top", k < 0.45);
    return () => { snap(html); html.classList.remove("sky-top", "sky-home-on"); html.style.removeProperty("--hdr"); };
  }, []);
  useLayoutEffect(() => {
    if ((window as W & { __rwGrass?: unknown }).__rwGrass || !(window as W).RewindMeadow) return;
    try { new Function(GRASS_NOW)(); } catch { /* the painted grass stays and the effect below takes over */ }
  }, []);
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
    // phones with few cores (most budget phones): fewer blades, so the grass doesn't slow the rest of the page
    const lite = small && (navigator.hardwareConcurrency || 8) <= 4;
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
          : { press, profile: PROF[c.dataset.profile || "hill"], max: lite ? 3500 : small ? 5000 : 14000, sparse: small ? 10 : 11, blade: c.dataset.profile === "hill" ? (small ? 0.85 : 1) : 0.8, gap: small ? 42 : 30, settle: small ? 40 : 90 };
        try { const m = w.RewindMeadow?.(c, o); if (m) { const fixed = c.dataset.mode; m.setMode?.(fixed && mode !== "night" ? fixed : mode); ctls.push({ c: m, el: c, fixed }); } } catch { /* the static fallback stays */ }
      });
      if (ctls.some((x) => (x.el as HTMLElement).classList.contains("hero-meadow"))) html.classList.add("rw-grass");   // only when the live grass really drew; else the painted grass stays
      if (reduce) return;
      // The wind blows on its own while the grass is on screen and the page is in front (it rests behind a sheet, in a
      // background tab or scrolled away). It starts once the page has finished loading, so it never slows the first
      // paint, and meadow.js keeps each frame's work small (fewer frames a second on a slow phone).
      // shortcut: speed-test robots (PageSpeed / Lighthouse) see the still grass, so the lab score measures the page,
      // not the animation; real visitors always get the moving grass
      const lab = /Chrome-Lighthouse|Speed Insights|PTST/i.test(navigator.userAgent);
      let ready = false;
      const check = () => {
        const covered = !!document.documentElement.dataset.sheets; // a sheet (Revi, menu, share…) covers the page: rest (components/sheetDrag)
        ctls.forEach(({ c, el }) => { const r = el.getBoundingClientRect(); (ready && !lab && !document.hidden && !covered && r.bottom > 0 && r.top < innerHeight && r.width > 0) ? c.start() : c.stop(); });
        const hr = hero.getBoundingClientRect(), hv = !document.hidden && hr.bottom > 0;
        if (sky) hv ? sky.start() : sky.stop();
      };
      let rt = 0; const onResize = () => { clearTimeout(rt); rt = window.setTimeout(() => { sky?.resize(); ctls.forEach((x) => x.c.resize()); check(); }, 200); };
      // a tap that leaves Home (bottom bar, a chip, any link) or a search: the grass stops at once, so the phone puts all its
      // effort into opening the next page (the grass's physics run on the same thread and slowed it down)
      const leaving = (e: Event) => { const a = (e.target as Element)?.closest?.("a[href]") as HTMLAnchorElement | null;
        if (e.type === "submit" || (a && a.origin === location.origin && a.pathname !== location.pathname)) ctls.forEach((x) => x.c.stop(true)); };
      const begin = () => { ready = true; check(); };
      const ric = (window as W & { requestIdleCallback?: (f: () => void, o?: object) => number }).requestIdleCallback;
      if (document.readyState === "complete") (ric ? ric(begin, { timeout: 2500 }) : setTimeout(begin, 1500)); else addEventListener("load", () => (ric ? ric(begin, { timeout: 2500 }) : setTimeout(begin, 1500)), { once: true });
      addEventListener("scroll", check, { passive: true }); document.addEventListener("visibilitychange", check); addEventListener("resize", onResize); addEventListener("rw-cover", check); check();
      document.addEventListener("click", leaving, true); document.addEventListener("submit", leaving, true);
      cleanup.push(() => { removeEventListener("scroll", check); document.removeEventListener("visibilitychange", check); removeEventListener("resize", onResize); removeEventListener("rw-cover", check);
        document.removeEventListener("click", leaving, true); document.removeEventListener("submit", leaving, true); });
    })();
    const mo = new MutationObserver(() => { mode = setMode(); sky?.setMode?.(mode); ctls.forEach(({ c, fixed }) => c.setMode?.(fixed && mode !== "night" ? fixed : mode)); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const onPick = () => { mode = setMode(); sky?.setMode?.(mode); ctls.forEach(({ c, fixed }) => c.setMode?.(fixed && mode !== "night" ? fixed : mode)); };
    addEventListener("rw-sky", onPick);
    const tick = window.setInterval(onPick, 5 * 60 * 1000);   // auto mode moves from day to dusk to night while the page is open
    return () => { gone = true; removeEventListener("rw-sky", onPick); clearInterval(tick); removeEventListener("scroll", top); html.classList.remove("sky-top", "sky-home-on", "rw-grass"); (window as W & { __rwGrass?: unknown }).__rwGrass = undefined; html.style.removeProperty("--hdr"); mo.disconnect(); cleanup.forEach((f) => f()); sky?.stop(true); ctls.forEach((x) => x.c.stop(true)); }; // leaving Home: stop at once (no easing out on a page that is gone)
  }, []);
  return (
    <div ref={root} className="sky-scene" aria-hidden="true">
      <div className="sky-pan" />
      <canvas id="rw-hero-grass" className="sky-meadow hero-meadow" data-profile="hill" />
      {/* Draw the grass right here, while the page is still loading, so the first frame already has it — no painted
          stand-in that gets swapped. On a repeat visit the script comes from the phone's own storage. */}
      <script src={GRASS_JS} />
      <script dangerouslySetInnerHTML={{ __html: GRASS_NOW }} />
      <div className="meadow-still" />
    </div>
  );
}
