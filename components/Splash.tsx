"use client";
// Launch splash for the installed app (home-screen icon only, once per session). The <head> script in layout.tsx
// decides before first paint and adds html.rw-splash; this plays Rewi's "rewind press" and fades the overlay out.
// Markers in rewi-splash-ink.json: intro 0–24, loop 24–84 (rests at 24/54/84), outro 84–126.
// The page is ready by the time this runs (first effect after hydration), so it goes straight to the outro at 1.6×.
import { useEffect, useRef } from "react";
import { isDark } from "./Rewi";

export const SPLASH_HEAD = `(function(){try{var d=document.documentElement;if(!matchMedia("(display-mode: standalone)").matches&&navigator.standalone!==true)return;if(sessionStorage.getItem("rwSplash"))return;sessionStorage.setItem("rwSplash","1");if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;d.classList.add("rw-splash")}catch(e){}})();`;

type Anim = { playSegments: (s: [number, number], force: boolean) => void; setSpeed: (n: number) => void; addEventListener: (e: string, f: () => void) => void; destroy: () => void };

export default function Splash() {
  const host = useRef<HTMLDivElement>(null); const ov = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = document.documentElement; if (!root.classList.contains("rw-splash")) return;
    let anim: Anim | null = null; let done = false;
    const end = () => {
      if (done) return; done = true;
      ov.current?.classList.add("out");
      setTimeout(() => { root.classList.remove("rw-splash"); anim?.destroy(); }, 320);
    };
    const safety = setTimeout(end, 3500); // never trap anyone behind the splash
    import("lottie-web/build/player/lottie_light").then((m) => {
      if (done || !host.current) return;
      const lottie = (m.default || m) as unknown as { loadAnimation: (o: Record<string, unknown>) => Anim };
      anim = lottie.loadAnimation({ container: host.current, renderer: "svg", loop: false, autoplay: false, path: `/rewi/rewi-splash-ink${isDark() ? "-dark" : ""}.json` });
      anim.addEventListener("DOMLoaded", () => {
        ov.current?.classList.add("live");
        anim!.setSpeed(1.6); anim!.playSegments([84, 126], true);
      });
      anim.addEventListener("complete", () => { clearTimeout(safety); end(); });
      anim.addEventListener("data_failed", end);
    }).catch(end);
    return () => clearTimeout(safety);
  }, []);
  return (
    <div ref={ov} className="rw-splash-ov" aria-hidden="true">
      <div className="rw-splash-box">
        {/* frame 0 of the animation is exactly the app icon: show the icon until the animation is drawn */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="rw-splash-icon" src="/icons/icon-192.png" alt="" />
        <div ref={host} className="rw-splash-anim" />
      </div>
    </div>
  );
}
