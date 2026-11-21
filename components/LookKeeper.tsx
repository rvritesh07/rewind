"use client";
// Keeps the look right while the site stays open: day → dusk as the clock moves (Auto never turns the app dark).
import { useEffect } from "react";
import { applyLook } from "@/lib/theme";

export default function LookKeeper() {
  useEffect(() => {
    applyLook();
    const f = () => applyLook();
    document.addEventListener("visibilitychange", f);
    const t = window.setInterval(f, 60_000);
    return () => { document.removeEventListener("visibilitychange", f); clearInterval(t); };
  }, []);
  return null;
}
