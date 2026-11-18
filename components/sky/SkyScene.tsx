"use client";
// Live sky (WebGL clouds), wind-driven meadow and the reading student. The heavy scripts live in /public/sky and
// load after first paint; until then (or without WebGL / with reduced motion) the painted still of the same sky shows.
import { useEffect, useRef } from "react";
import CalmHills from "./CalmHills";

type Ctl = { start: () => void; stop: () => void; resize: () => void; setMode?: (m: string) => void; wind?: (x: number) => number };
type W = Window & { RewindSky?: (c: HTMLCanvasElement, o: object) => Ctl | null; RewindMeadow?: (c: HTMLCanvasElement, o: object) => Ctl | null;
  RewindReader?: (c: HTMLCanvasElement, img: string, rig: string, wind: () => number, mirror: boolean) => Ctl | null };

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

export default function SkyScene({ calm = false }: { calm?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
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
    let gone = false; const ctls: { c: Ctl; el: Element; fixed?: string }[] = []; let boy: Ctl | null = null; let sky: Ctl | null = null;
    const cleanup: (() => void)[] = [];
    // The scene (sky, grass, boy) stays hidden until all of it is drawn, then appears in one soft fade — never piece
    // by piece. If that takes too long (slow phone or network), the painted stills of the same scene appear instead.
    const heroBox = home.querySelector(".sky-hero") as HTMLElement;
    const reveal = () => heroBox.classList.add("ready");
    if (calm) reveal();
    else { const late = window.setTimeout(() => { if (!heroBox.classList.contains("ready")) { if (!heroBox.classList.contains("live")) heroBox.classList.add("still"); reveal(); } }, 1600); cleanup.push(() => clearTimeout(late)); }
    const stillBoy = home.querySelector(".sky-boy-still") as HTMLImageElement | null;
    const boyShown = stillBoy ? Promise.race([stillBoy.decode().catch(() => {}), new Promise((r) => setTimeout(r, 1200))]) : Promise.resolve();
    (async () => {
      // calm hero: drawn with plain HTML/CSS; only the grass in the boxes further down uses a script
      if (calm) { if (!home.querySelector("canvas.sky-meadow")) return; try { await load("/sky/meadow.js"); } catch { return; } }
      else { try { await Promise.all(["/sky/clouds.js", "/sky/meadow.js", "/sky/boyrig.js?v=2"].map(load)); } catch { heroBox.classList.add("still"); reveal(); return; } }
      if (gone) return; const w = window as W; const hero = home.querySelector(".sky-hero") as HTMLElement;
      if (!calm) {
        try { sky = w.RewindSky?.(home.querySelector(".sky-gl") as HTMLCanvasElement, { scale: small ? 0.32 : 0.45, speed: 0.3 }) || null; } catch { sky = null; }
        if (sky) { sky.setMode?.(mode); hero.classList.add("live"); } else hero.classList.add("still");
      }
      const reader = home.querySelector(".sky-reader") as HTMLElement | null;
      home.querySelectorAll<HTMLCanvasElement>("canvas.sky-meadow").forEach((c) => {
        if (c.clientWidth < 2) return;
        const fringe = c.classList.contains("fringe"), bokeh = c.classList.contains("sky-bokeh");
        // Where he lies the grass is flattened: blades under him are pressed nearly flat, the ones around him
        // are pushed outward (left of his centre lean left, right lean right) and spring back the further away they are.
        let press: ((x: number, y: number) => { k: number; side: number }) | undefined;
        const box = () => { const cr = c.getBoundingClientRect(), r = reader!.getBoundingClientRect(); return { cx: r.left - cr.left + r.width * 0.5, by: r.bottom - cr.top - r.height * 0.1, w: r.width, h: r.height }; };
        if (reader && !bokeh && (fringe || c.parentElement?.contains(reader))) press = (x, y) => {
          const b = fringe ? { cx: c.clientWidth / 2, by: c.clientHeight * 0.4, w: c.clientWidth * 0.86, h: c.clientHeight * 2.6 } : box();
          const dx = (x - b.cx) / (b.w * 0.5), dy = (y - b.by) / (b.h * 0.3), d = Math.sqrt(dx * dx + dy * dy);
          return { k: d >= 1 ? 0 : Math.min(1, (1 - d) / 0.45), side: x < b.cx ? -1 : 1 };   // only right under and beside him
        };
        const o = bokeh ? { noGround: true, profile: PROF.bokeh, max: small ? 14 : 26, sparse: 1, blade: small ? 2.6 : 3.4, shade: 1.15, wind: 2.6 }
          : fringe ? { noGround: true, press, profile: PROF.fringe, max: 140, sparse: 9, blade: 0.32, shade: 0.75, wind: 2.2 }
          : { press, profile: PROF[c.dataset.profile || "hill"], max: small ? 7000 : 14000, sparse: small ? 10 : 11, blade: c.dataset.profile === "hill" ? (small ? 0.85 : 1) : 0.8 };
        try { const m = w.RewindMeadow?.(c, o); if (m) { const fixed = c.dataset.mode; m.setMode?.(fixed && mode !== "night" ? fixed : mode); ctls.push({ c: m, el: c, fixed }); } } catch { /* the static fallback stays */ }
      });
      hero.classList.add("grass-live");
      const heroM = ctls.find((x) => (x.el as HTMLElement).classList.contains("hero-meadow"));
      const bc = home.querySelector(".sky-boy") as HTMLCanvasElement | null;
      // the canvas draws the same picture the <picture> already chose (AVIF or WebP), so it is downloaded once
      const still = home.querySelector(".sky-boy-still") as HTMLImageElement | null;
      if (bc) { try { boy = w.RewindReader?.(bc, still?.currentSrc || "/sky/boy-cut.webp", "/sky/rig.png", () => {
        const m = heroM?.c; if (!m?.wind) return 3; const cr = (heroM!.el as HTMLElement).getBoundingClientRect(), r = bc.getBoundingClientRect();
        return m.wind(r.left - cr.left + r.width * 0.7); }, true) || null; } catch { boy = null; } }
      // the moving boy takes over from the identical still once his picture is drawn (no blank frame)
      if (boy && bc) bc.addEventListener("rw-ready", () => reader?.classList.add("live"), { once: true });
      if (!calm) { await boyShown; if (!gone) requestAnimationFrame(() => requestAnimationFrame(reveal)); }
      if (reduce) return;
      const check = () => {
        ctls.forEach(({ c, el }) => { const r = el.getBoundingClientRect(); (!document.hidden && r.bottom > 0 && r.top < innerHeight && r.width > 0) ? c.start() : c.stop(); });
        const hr = hero.getBoundingClientRect(), hv = !document.hidden && hr.bottom > 0;
        if (sky) hv ? sky.start() : sky.stop(); if (boy) hv ? boy.start() : boy.stop();
      };
      let rt = 0; const onResize = () => { clearTimeout(rt); rt = window.setTimeout(() => { sky?.resize(); ctls.forEach((x) => x.c.resize()); boy?.resize(); check(); }, 200); };
      addEventListener("scroll", check, { passive: true }); document.addEventListener("visibilitychange", check); addEventListener("resize", onResize); check();
      cleanup.push(() => { removeEventListener("scroll", check); document.removeEventListener("visibilitychange", check); removeEventListener("resize", onResize); });
    })();
    const mo = new MutationObserver(() => { mode = setMode(); sky?.setMode?.(mode); ctls.forEach(({ c, fixed }) => c.setMode?.(fixed && mode !== "night" ? fixed : mode)); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const onPick = () => { mode = setMode(); sky?.setMode?.(mode); ctls.forEach(({ c, fixed }) => c.setMode?.(fixed && mode !== "night" ? fixed : mode)); };
    addEventListener("rw-sky", onPick);
    const tick = window.setInterval(onPick, 5 * 60 * 1000);   // auto mode moves from day to dusk to night while the page is open
    return () => { gone = true; removeEventListener("rw-sky", onPick); clearInterval(tick); removeEventListener("scroll", top); html.classList.remove("sky-top", "sky-home-on"); html.style.removeProperty("--hdr"); mo.disconnect(); cleanup.forEach((f) => f()); sky?.stop(); boy?.stop(); ctls.forEach((x) => x.c.stop()); };
  }, [calm]);
  if (!calm) return (
    <div ref={root} className="sky-scene" aria-hidden="true">
      <canvas className="sky-gl" />
      <div className="sky-reader">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <picture>
          <source srcSet="/sky/boy-cut.avif" type="image/avif" />
          <img className="sky-boy-still" src="/sky/boy-cut.webp" alt="" width={1140} height={590} />
        </picture>
        <canvas className="sky-boy" />
        <canvas className="sky-meadow fringe" />
      </div>
      <div className="meadow-still" />
      <canvas className="sky-meadow hero-meadow" data-profile="hill" />
      <canvas className="sky-meadow sky-bokeh" data-profile="bokeh" />
    </div>
  );
  return (
    <div ref={root} className="sky-scene calm" aria-hidden="true">
      {/* drawn by the page itself, so the scene is complete and already moving from the very first frame */}
      <div className="calm-sun" />
      <div className="calm-stars" />
      {[1, 2, 3, 4, 5].map((n) => <div key={n} className={`calm-cloud k${n}`} />)}
      <div className="sky-reader">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <picture>
          <source srcSet="/sky/boy-cut.avif" type="image/avif" />
          <img className="sky-boy-still" src="/sky/boy-cut.webp" alt="" width={1140} height={590} fetchPriority="high" decoding="async" />
        </picture>
      </div>
      <CalmHills />
    </div>
  );
}
