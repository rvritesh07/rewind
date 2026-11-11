"use client";
// Rewi, the Rewind mascot: hand-drawn ink Lottie loops (public/rewi). Decorative only — never clickable.
// Shows the resting-pose still at once (no layout jump), plays the loop once it scrolls into view, pauses off-screen,
// follows light/dark theme, and stays still for "reduce motion".
import { useEffect, useRef, useState } from "react";

export type RewiName = "hero" | "paper-hero" | "upload" | "blurry" | "leaderboard" | "saved" | "no-results" | "404"
  | "donate-heart" | "loading" | "upload-success" | "upload-failed" | "blocked" | "not-admin";

// width / height of each artwork
const RATIO: Record<RewiName, string> = {
  hero: "1 / 1", "paper-hero": "1 / 1", upload: "1 / 1", blurry: "5 / 4", leaderboard: "1 / 1", saved: "1 / 1",
  "no-results": "5 / 4", "404": "5 / 3", "donate-heart": "1 / 1", loading: "1 / 1", "upload-success": "1 / 1",
  "upload-failed": "1 / 1", blocked: "1 / 1", "not-admin": "1 / 1",
};

type Anim = { play: () => void; pause: () => void; destroy: () => void };
type LottieLib = { loadAnimation: (o: Record<string, unknown>) => Anim };
let lib: Promise<LottieLib> | null = null;
const loadLib = () => (lib ||= import("lottie-web/build/player/lottie_light").then((m) => (m.default || m) as unknown as LottieLib));

export const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t === "dark" || (!t && window.matchMedia("(prefers-color-scheme: dark)").matches);
};

export default function Rewi({ name, className = "", width, still = false }: { name: RewiName; className?: string; width?: number | string; still?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [dark, setDark] = useState(false);
  const [live, setLive] = useState(false); // animation has drawn its first frame: hide the still

  useEffect(() => { // theme: initial + changes from the menu toggle or the system
    const upd = () => setDark(isDark());
    upd();
    const mo = new MutationObserver(upd); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)"); mq.addEventListener?.("change", upd);
    return () => { mo.disconnect(); mq.removeEventListener?.("change", upd); };
  }, []);

  useEffect(() => {
    const el = box.current; if (!el || still) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let anim: Anim | null = null; let gone = false; let visible = false; let host: HTMLDivElement | null = null;
    const start = async () => {
      if (anim || gone) return;
      const lottie = await loadLib(); if (gone) return;
      host = document.createElement("div"); host.className = "rewi-play"; el.appendChild(host);
      anim = lottie.loadAnimation({ container: host, renderer: "svg", loop: true, autoplay: visible, path: `/rewi/rewi-${name}-ink-loop${dark ? "-dark" : ""}.json`,
        rendererSettings: { preserveAspectRatio: "xMidYMid meet", progressiveLoad: true } });
      (anim as unknown as { addEventListener: (e: string, f: () => void) => void }).addEventListener("DOMLoaded", () => { if (!gone) setLive(true); });
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) { if (!anim) start(); else anim.play(); } else anim?.pause();
    }, { rootMargin: "120px" });
    io.observe(el);
    const vis = () => { if (document.hidden) anim?.pause(); else if (visible) anim?.play(); };
    document.addEventListener("visibilitychange", vis);
    return () => { gone = true; io.disconnect(); document.removeEventListener("visibilitychange", vis); anim?.destroy(); host?.remove(); setLive(false); };
  }, [name, dark, still]);

  return (
    <div ref={box} className={`rewi ${live ? "is-live" : ""} ${className}`} style={{ aspectRatio: RATIO[name], ...(width ? { width } : {}) }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="rewi-still" src={`/rewi/stills/rewi-${name}${dark ? "-dark" : ""}.svg`} alt="" draggable={false} />
    </div>
  );
}
