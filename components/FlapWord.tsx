"use client";
// Hero word as a railway-station split-flap board: every letter clatters through the alphabet and lands on the
// next exam or university name, like a departures board announcing where the papers are from.
import { useEffect, useRef, useState } from "react";

const POOL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const rnd = () => POOL[Math.floor(Math.random() * POOL.length)];

export default function FlapWord({ words }: { words: string[] }) {
  const list = words.map((w) => w.toUpperCase());
  const [chars, setChars] = useState<string[]>(() => [...(list[0] || "")]);
  const [flip, setFlip] = useState<boolean[]>([]);
  const idx = useRef(0);

  useEffect(() => {
    if (list.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timers: number[] = [];
    const go = () => {
      idx.current = (idx.current + 1) % list.length;
      const target = [...list[idx.current]];
      const n = target.length; const start = Date.now();
      setChars((c) => Array.from({ length: n }, (_, i) => c[i] || " "));
      const tick = window.setInterval(() => {
        const t = Date.now() - start; let done = true;
        setChars(target.map((ch, i) => { const settle = 260 + i * 90; if (t >= settle) return ch; done = false; return ch === " " ? " " : rnd(); }));
        setFlip(target.map((_, i) => t < 260 + i * 90));
        if (done) { window.clearInterval(tick); setFlip([]); }
      }, 55);
      timers.push(tick);
    };
    const loop = window.setInterval(go, 3200);
    return () => { window.clearInterval(loop); timers.forEach((x) => window.clearInterval(x)); timers = []; };
  }, [list.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <span className="flap" aria-hidden="true">
      <span className="flap-tag"><i>◀◀</i>REW</span>
      {chars.map((ch, i) => <span key={i} className={`fl${flip[i] ? " go" : ""}${ch === " " ? " sp" : ""}`}><b>{ch === " " ? " " : ch}</b></span>)}
    </span>
  );
}
