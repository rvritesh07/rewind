"use client";
// Keeps the look right while the site stays open: day → dusk → night as the clock moves, and follows the phone
// switching between light and dark mode.
import { useEffect } from "react";
import { applyLook } from "@/lib/theme";

export default function LookKeeper() {
  useEffect(() => {
    applyLook();
    const mq = matchMedia("(prefers-color-scheme: dark)"); const f = () => applyLook();
    mq.addEventListener?.("change", f); document.addEventListener("visibilitychange", f);
    const t = window.setInterval(f, 60_000);
    return () => { mq.removeEventListener?.("change", f); document.removeEventListener("visibilitychange", f); clearInterval(t); };
  }, []);
  return null;
}
