"use client";
// What students typed into search over the last two weeks. Searches that found nothing come first: those are
// papers to add (or words the search should understand).
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Row = { q: string; n: number; zero: number; last_at: string };
export default function Searches() {
  const sb = supabase();
  const [rows, setRows] = useState<Row[] | null>(null); const [days, setDays] = useState(14); const [only, setOnly] = useState(true);
  useEffect(() => { sb?.rpc("search_summary", { p_days: days }).then(({ data }) => setRows((data || []) as Row[])); }, [sb, days]);
  const list = (rows || []).filter((r) => !only || r.zero > 0);
  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Searches</h2>
      <p className="hint">Only the words typed are kept — no names or devices. Click one to try it yourself.</p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "10px 0 14px" }}>
        <select value={days} onChange={(e) => setDays(+e.target.value)}>{[1, 7, 14, 30, 90].map((d) => <option key={d} value={d}>Last {d} day{d > 1 ? "s" : ""}</option>)}</select>
        <label><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> Only searches that found nothing</label>
      </div>
      {rows === null ? <p className="hint">Loading…</p> : !list.length ? <p className="hint">{only ? "Every search found something." : "No searches yet."}</p> : (
        <table className="table"><thead><tr><th>Search</th><th>Times</th><th>Found nothing</th><th>Last</th></tr></thead>
          <tbody>{list.map((r) => <tr key={r.q}><td><a href={`/papers?q=${encodeURIComponent(r.q)}`} target="_blank" rel="noreferrer">{r.q}</a></td><td>{r.n}</td><td>{r.zero || ""}</td><td>{new Date(r.last_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td></tr>)}</tbody></table>)}
    </section>);
}
