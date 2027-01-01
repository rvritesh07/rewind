"use client";
// The admin's charts, one ink on the page colour: daily columns with a readout, and ranked rows with a bar. Every value
// can be read without hovering (the rows print it; the columns have a table under "Show as a table").
import { useState } from "react";

export const nf = (n: number) => Math.round(n).toLocaleString("en-IN");
const dayName = (d: string, long = false) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(long ? { weekday: "short" } : {}), timeZone: "Asia/Kolkata" });
/** A round number at or above n, for the top line. */
const nice = (n: number) => { if (n <= 4) return 4; const p = 10 ** Math.floor(Math.log10(n)); return [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= n)!; };

export function Columns({ data, name, fmt = nf, label = (k) => dayName(k), long = (k) => dayName(k, true) }: { data: { k: string; n: number }[]; name: string; fmt?: (n: number) => string; label?: (k: string) => string; long?: (k: string) => string }) {
  const [at, setAt] = useState<number | null>(null); const max = nice(Math.max(0, ...data.map((d) => d.n))), i = at ?? data.length - 1, d = data[i];
  const pick = (e: React.PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(data.length - 1, Math.floor(((e.clientX - r.left) / r.width) * data.length)))); };
  const marks = data.length <= 8 ? data.map((_, x) => x) : [0, Math.round((data.length - 1) / 2), data.length - 1];
  return (
    <div className="ch">
      <p className="ch-read" aria-live="polite"><b>{fmt(d?.n || 0)}</b> <span>{d ? long(d.k) : ""}</span></p>
      <div className="ch-plot"><span className="ch-y" aria-hidden="true"><i>{fmt(max)}</i><i>{fmt(max / 2)}</i><i>0</i></span>
        <div className="ch-cols" role="slider" tabIndex={0} aria-label={`${name}, by day. Use the arrow keys.`} aria-valuemin={0} aria-valuemax={data.length - 1} aria-valuenow={i} aria-valuetext={d ? `${long(d.k)}: ${fmt(d.n)}` : ""}
          onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => { const s = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (s) { e.preventDefault(); setAt(Math.max(0, Math.min(data.length - 1, i + s))); } }}>
          {data.map((x, k) => <span key={x.k} className={k === at ? "on" : undefined}><i style={{ height: x.n ? `max(2px, ${(x.n / max) * 100}%)` : 0 }} /></span>)}
        </div></div>
      <div className="ch-x" aria-hidden="true">{marks.map((k) => <span key={k} style={{ left: `${((k + 0.5) / data.length) * 100}%` }}>{label(data[k].k)}</span>)}</div>
      <details className="ch-tab"><summary>Show as a table</summary><table><tbody>{[...data].reverse().map((x) => <tr key={x.k}><td>{long(x.k)}</td><td>{fmt(x.n)}</td></tr>)}</tbody></table></details>
    </div>);
}

export type RankRow = { k: string; n: number; note?: string; href?: string; onClick?: () => void };
/** share: each row's part of the whole (pass the whole), in place of comparing rows with the longest one. */
export function Rank({ rows, empty, share, fmt = nf }: { rows: RankRow[]; empty: string; share?: number; fmt?: (n: number) => string }) {
  if (!rows.length) return <p className="hint">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.n), 1);
  return (
    <ol className="rk">{rows.map((r) => {
      const inner = <><span className="rk-t"><span>{r.k}</span><b>{fmt(r.n)}{share ? <em>{Math.round((r.n / share) * 100)}%</em> : null}</b></span><i aria-hidden="true"><u style={{ width: `${(r.n / (share || max)) * 100}%` }} /></i>{r.note && <small>{r.note}</small>}</>;
      return <li key={r.k}>{r.href ? <a href={r.href} target="_blank" rel="noopener">{inner}</a> : r.onClick ? <button type="button" onClick={r.onClick}>{inner}</button> : <div>{inner}</div>}</li>;
    })}</ol>);
}

export function Tile({ label, value, was, days, hint, on, onClick }: { label: string; value: string; was?: { now: number; then: number } | null; days?: number; hint?: string; on?: boolean; onClick?: () => void }) {
  const c = was && was.then >= 10 ? /* against a handful, a percentage says nothing */ Math.round(((was.now - was.then) / was.then) * 100) : null;
  const body = <><span>{label}</span><b>{value}</b><small>{c !== null ? <><em className={c < 0 ? "down" : c > 0 ? "up" : ""}>{c > 0 ? "▲" : c < 0 ? "▼" : ""} {Math.abs(c)}%</em> on the {days} days before</> : hint || " "}</small></>;
  return onClick ? <button type="button" className="tl" aria-pressed={!!on} onClick={onClick}>{body}</button> : <div className="tl">{body}</div>;
}
