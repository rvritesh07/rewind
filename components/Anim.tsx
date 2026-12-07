"use client";
// One of the app's small empty-state animations (lib/anims.ts), played by Lottie's light SVG player. The player and the
// drawing load only when the animation is on screen's page; with reduced motion it shows one still frame.
import { useEffect, useRef } from "react";
import type { AnimName } from "@/lib/anims";

export default function Anim({ name, size = 150 }: { name: AnimName; size?: number }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let off = false, stop = () => {};
    import("@/lib/anims").then((A) => Promise.all([import("lottie-web/build/player/lottie_light"), A.ANIMS[name](), A.STILL[name]])).then(([{ default: lottie }, data, frame]) => {
      if (off || !box.current) return;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const a = lottie.loadAnimation({ container: box.current, renderer: "svg", loop: true, autoplay: !still, animationData: data.default });
      if (still) a.goToAndStop(frame, true);
      stop = () => a.destroy();
    }).catch(() => {});
    return () => { off = true; stop(); };
  }, [name]);
  return <span ref={box} className="rw-anim" style={{ width: size, height: size }} aria-hidden="true" />;
}
