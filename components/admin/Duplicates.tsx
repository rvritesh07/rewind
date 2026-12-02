"use client";
// Admin → Inbox → Duplicates: two papers that are probably the same one (scripts/dupes.ts, weekly). Sure ones are
// merged on their own; these need a person: a different year or set, or a little less alike. Keeping one unpublishes
// the other and forwards its address; "Different" keeps both and the pair isn't asked again. Owner and admins only.
import { useEffect, useState } from "react";
import Link from "next/link";
import { authHeader } from "../feedbackSend";
import "./dupes.css";

type Pair = { a: string; b: string; score: number; how: string;
  a_year: number; a_variant: string; a_subject: string; a_course: string; a_body: string; a_file: number; a_typed: number;
  b_year: number; b_variant: string; b_subject: string; b_course: string; b_body: string; b_file: number; b_typed: number };

function Side({ id, body, course, subject, year, variant, file, typed }: { id: string; body: string; course: string; subject: string; year: number; variant: string; file: number; typed: number }) {
  return (
    <Link href={`/paper/${id}`} target="_blank" className="dp-side">
      <b>{subject}</b>
      <span>{[course, year, variant !== "Main exam" ? variant : null].filter(Boolean).join(" · ")}</span>
      <small>{body} · {file ? "PDF" : ""}{file && typed ? " + " : ""}{typed ? "retyped" : ""}</small>
    </Link>);
}

export default function Duplicates() {
  const [pairs, setPairs] = useState<Pair[] | null>(null); const [busy, setBusy] = useState(""); const [msg, setMsg] = useState("");
  const load = () => authHeader().then((h) => fetch("/api/admin/dupes", { headers: h, cache: "no-store" }).then((r) => r.json()).then((j) => setPairs(j.pairs || [])).catch(() => setPairs([])));
  useEffect(() => { void load(); }, []);
  const act = async (p: Pair, action: "keep-a" | "keep-b" | "different") => {
    setBusy(`${p.a}|${p.b}`); setMsg("");
    const r = await fetch("/api/admin/dupes", { method: "POST", headers: { "content-type": "application/json", ...(await authHeader()) }, body: JSON.stringify({ a: p.a, b: p.b, action }) });
    setBusy("");
    if (r.ok) setPairs((x) => (x || []).filter((y) => !(y.a === p.a && y.b === p.b) && (action === "different" || (y.a !== (action === "keep-a" ? p.b : p.a) && y.b !== (action === "keep-a" ? p.b : p.a)))));
    else setMsg((await r.json().catch(() => ({}))).error || "That didn't work.");
  };
  if (!pairs) return <p className="hint">Loading…</p>;
  if (!pairs.length) return <p className="hint">No likely duplicates waiting. The weekly check merges the sure ones on its own.</p>;
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <p className="hint" style={{ margin: 0 }}>{pairs.length} pair{pairs.length === 1 ? "" : "s"} that look like one paper. Open both to compare; the one you keep stays, the other is hidden and its link forwards here.</p>
      {msg && <p className="hint" role="status">{msg}</p>}
      {pairs.map((p) => {
        const k = `${p.a}|${p.b}`;
        return (
          <div key={k} className="dp-pair">
            <div className="dp-top"><span className="dp-score">{Math.round(p.score * 100)}% same{p.how.startsWith("same file") ? " · same file" : ""}</span></div>
            <div className="dp-sides">
              <Side id={p.a} body={p.a_body} course={p.a_course} subject={p.a_subject} year={p.a_year} variant={p.a_variant} file={p.a_file} typed={p.a_typed} />
              <Side id={p.b} body={p.b_body} course={p.b_course} subject={p.b_subject} year={p.b_year} variant={p.b_variant} file={p.b_file} typed={p.b_typed} />
            </div>
            <div className="dp-acts">
              <button className="btn btn-sm" disabled={busy === k} onClick={() => act(p, "keep-a")}>Keep left</button>
              <button className="btn btn-sm" disabled={busy === k} onClick={() => act(p, "keep-b")}>Keep right</button>
              <button className="btn btn-sm btn-ghost" disabled={busy === k} onClick={() => act(p, "different")}>Different papers</button>
            </div>
          </div>);
      })}
    </div>);
}
