"use client";
// A picture that shimmers like the rest of the loading page until it has arrived. If it can't (no internet), `lost` takes
// its place instead of the browser's broken-picture icon, and the picture is asked for again once the internet is back.
import { useEffect, useRef, useState, type ImgHTMLAttributes, type ReactNode } from "react";

export default function Pic({ className = "", lost, ...p }: ImgHTMLAttributes<HTMLImageElement> & { lost: ReactNode }) {
  const [is, setIs] = useState<"coming" | "here" | "lost">("coming"); const [go, setGo] = useState(0); const el = useRef<HTMLImageElement>(null);
  useEffect(() => { if (el.current?.complete) setIs(el.current.naturalWidth ? "here" : "lost"); }, [go]); // it can arrive (or fail) before the page's scripts do
  useEffect(() => {
    if (is !== "lost") return;
    const again = () => { setIs("coming"); setGo((n) => n + 1); };
    addEventListener("online", again);
    const t = navigator.onLine && go < 3 ? setTimeout(again, 4000 * (go + 1)) : undefined; // a weak signal: three more tries
    return () => { removeEventListener("online", again); clearTimeout(t); };
  }, [is, go]);
  if (is === "lost") return lost;
  return <img key={go} ref={el} alt="" {...p} className={is === "here" ? className : `${className} skl`} onLoad={() => setIs("here")} onError={() => setIs("lost")} />;
}
