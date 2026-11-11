"use client";
import { useState } from "react";
import Link from "next/link";
import type { Lang } from "@/lib/i18n";

export default function SkyYears({ years, total, lang }: { years: [number, number][]; total: number; lang: Lang }) {
  const hi = lang === "hi"; const max = Math.max(1, ...years.map((y) => y[1]));
  const busiest = years.reduce((a, b) => (b[1] > a[1] ? b : a), years[0] || [0, 0]);
  const [on, setOn] = useState<number>(busiest[0]); const cur = years.find((y) => y[0] === on);
  if (!years.length) return null;
  return (
    <div className="sky-log">
      <div className="top"><div><span className="sky-eye">{hi ? "किसी भी साल पर जाएँ" : "Rewind to any year"}</span>
        <b>{cur ? (hi ? `${cur[0]} के ${cur[1].toLocaleString("en-IN")} पेपर` : `${cur[1].toLocaleString("en-IN")} paper${cur[1] === 1 ? "" : "s"} from ${cur[0]}`) : `${total}`}</b></div>
        {cur && <Link className="go" href={`/papers?year=${cur[0]}`}>{hi ? `${cur[0]} के पेपर देखें` : `See ${cur[0]} papers`} →</Link>}</div>
      <div className="alt" style={{ gridTemplateColumns: `repeat(${years.length},minmax(0,1fr))` }}>
        {years.map(([y, n]) => (
          <button key={y} type="button" className={y === on ? "on" : ""} onClick={() => setOn(y)} aria-label={`${y}: ${n}`} aria-pressed={y === on}>
            <span style={{ height: `${Math.max(10, Math.sqrt(n / max) * 170)}px` }} /><small>{y}</small>
          </button>))}
      </div>
    </div>
  );
}
