"use client";
// What students typed into search. Two views: the most frequent searches, and the ones that found nothing, or only the closest (papers to
// add, or words the search should understand).
import { useEffect, useState } from "react";
import { db } from "@/lib/db/client";
import { fmtDate } from "./shared";

type Row = { q: string; n: number; zero: number; near: number; last_at: string };
export default function Searches() {
  const [rows, setRows] = useState<Row[] | null>(null); const [days, setDays] = useState(14); const [view, setView] = useState<"top" | "none">("top");
  useEffect(() => { setRows(null); db.rpc("search_summary", { p_days: days }).then(({ data }) => setRows((data || []) as Row[])); }, [days]);
  const all = rows || [];
  const list = view === "none" ? all.filter((r) => r.zero + r.near > 0) : [...all].sort((a, b) => b.n - a.n);
  const total = all.reduce((a, r) => a + r.n, 0), empty = all.reduce((a, r) => a + r.zero, 0), near = all.reduce((a, r) => a + r.near, 0);
  return (
    <div className="panel" style={{ display: "grid", gap: 14 }}>
      <div className="search-bar">
        <div className="lang" role="group" aria-label="View">
          <button aria-pressed={view === "top"} onClick={() => setView("top")}>Most searched</button>
          <button aria-pressed={view === "none"} onClick={() => setView("none")}>Not found{empty + near ? ` (${all.filter((r) => r.zero + r.near > 0).length})` : ""}</button>
        </div>
        <div className="select" style={{ minWidth: 160 }}><select aria-label="Period" value={days} onChange={(e) => setDays(+e.target.value)}>{[1, 7, 14, 30, 90].map((d) => <option key={d} value={d}>{d === 1 ? "Today" : `Last ${d} days`}</option>)}</select></div>
      </div>
      {rows && <p className="hint" style={{ margin: 0 }}>{total} search{total === 1 ? "" : "es"} · {all.length} different · {empty} found nothing, {near} only something close. Only the words typed are kept — no names or devices.</p>}
      {rows === null ? <p className="hint">Loading…</p> : !list.length ? <p className="hint" style={{ textAlign: "center", padding: 16 }}>{view === "none" ? "Every search found something." : "No searches in this period yet."}</p> : (
        <div className="table-wrap"><table className="table"><thead><tr><th>Search</th><th>Times</th><th>Found nothing</th><th>Only close</th><th>Last</th></tr></thead>
          <tbody>{list.slice(0, 200).map((r) => <tr key={r.q}><td><a href={`/papers?q=${encodeURIComponent(r.q)}`} target="_blank" rel="noreferrer">{r.q}</a></td><td>{r.n}</td><td>{r.zero ? <b style={{ color: "var(--pen)" }}>{r.zero}</b> : "—"}</td><td>{r.near || "—"}</td><td className="hint">{fmtDate(r.last_at)}</td></tr>)}</tbody></table></div>)}
    </div>);
}
