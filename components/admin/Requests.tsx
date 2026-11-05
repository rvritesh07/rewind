"use client";
// Paper requests from students, most asked first. Mark them done once the paper is on the site.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Req = { id: string; created_at: string; body: string; course: string | null; semester: string | null; subject: string; year: string | null; note: string | null; status: string };
const key = (r: Req) => [r.body, r.course, r.semester, r.subject, r.year].map((x) => (x || "").toLowerCase().replace(/[^a-z0-9]/g, "")).join("|");

export default function Requests() {
  const sb = supabase();
  const [rows, setRows] = useState<Req[] | null>(null); const [show, setShow] = useState<"open" | "all">("open");
  const load = () => { sb?.from("paper_requests").select("*").order("created_at", { ascending: false }).limit(500).then(({ data }) => setRows((data || []) as Req[])); };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  const mark = async (ids: string[], status: string) => { await sb?.from("paper_requests").update({ status }).in("id", ids); load(); };
  if (!rows) return <div className="panel"><p className="hint">Loading…</p></div>;
  const list = rows.filter((r) => show === "all" || r.status === "open");
  const groups = [...list.reduce((m, r) => { const k = key(r); const g = m.get(k); g ? g.push(r) : m.set(k, [r]); return m; }, new Map<string, Req[]>()).values()].sort((a, b) => b.length - a.length);
  return (
    <div className="panel">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <h2 style={{ margin: 0 }}>Paper requests</h2>
        <div className="lang"><button aria-pressed={show === "open"} onClick={() => setShow("open")}>Open</button><button aria-pressed={show === "all"} onClick={() => setShow("all")}>All</button></div>
      </div>
      <p className="hint">What students searched for and couldn&apos;t find. The same request from several students is grouped.</p>
      {!groups.length ? <p className="hint">No requests yet.</p> : (
        <div style={{ display: "grid", gap: 10, marginTop: 12 }}>{groups.map((g) => { const r = g[0]; return (
          <div key={r.id} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px", display: "grid", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <b>{r.subject}{r.year ? ` · ${r.year}` : ""}</b>
              <span className="hint">{g.length > 1 ? `${g.length} students · ` : ""}{new Date(r.created_at).toLocaleDateString("en-IN")}{r.status !== "open" ? ` · ${r.status}` : ""}</span>
            </div>
            <span className="hint">{[r.body, r.course, r.semester].filter(Boolean).join(" · ")}</span>
            {g.filter((x) => x.note).map((x) => <span key={x.id} style={{ fontSize: ".88rem" }}>“{x.note}”</span>)}
            {r.status === "open" && <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
              <button className="btn btn-sm btn-primary" onClick={() => mark(g.map((x) => x.id), "done")}>Added ✓</button>
              <button className="btn btn-sm" onClick={() => mark(g.map((x) => x.id), "dismissed")}>Dismiss</button></div>}
          </div>); })}</div>
      )}
    </div>
  );
}
