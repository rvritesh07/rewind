"use client";
// Paper requests from students, most asked first. Mark them done once the paper is on the site (with its link, so the
// student can open it from their account), or dismiss them with a short reason the student sees.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fmtDate } from "./shared";

type Req = { id: string; created_at: string; body: string; course: string | null; semester: string | null; subject: string; year: string | null; note: string | null; status: string; paper_id?: string | null; reason?: string | null };
const REASONS = ["Not released by the board yet", "Couldn't find it anywhere", "Exam not held that year", "We only post question papers"];
const key = (r: Req) => [r.body, r.course, r.semester, r.subject, r.year].map((x) => (x || "").toLowerCase().replace(/[^a-z0-9]/g, "")).join("|");

export default function Requests() {
  const sb = supabase();
  const [rows, setRows] = useState<Req[] | null>(null); const [show, setShow] = useState<"open" | "all">("open");
  const call = async (init: RequestInit = {}, q = "?all=1") => { const tok = (await sb?.auth.getSession())?.data.session?.access_token; return fetch(`/api/requests${q}`, { ...init, cache: "no-store", headers: { "content-type": "application/json", ...(tok ? { authorization: `Bearer ${tok}` } : {}) } }).then((r) => r.json()); };
  const load = () => { call().then((d) => setRows((d.list || []) as Req[])).catch(() => setRows([])); };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the card being answered: "done" asks for the paper's link, "dismissed" for a reason
  const [ask, setAsk] = useState<{ id: string; status: "done" | "dismissed"; text: string; err?: string } | null>(null);
  const mark = async (ids: string[], status: string, extra: { paper?: string; reason?: string } = {}) => {
    const r = await call({ method: "PATCH", body: JSON.stringify({ ids, status, ...extra }) }, "");
    if (r?.error) { setAsk((a) => a && { ...a, err: r.error }); return; }
    setAsk(null); load(); window.dispatchEvent(new Event("rw:inbox"));
  };
  if (!rows) return <div className="panel"><p className="hint">Loading…</p></div>;
  const list = rows.filter((r) => show === "all" || r.status === "open");
  const groups = [...list.reduce((m, r) => { const k = key(r); const g = m.get(k); g ? g.push(r) : m.set(k, [r]); return m; }, new Map<string, Req[]>()).values()].sort((a, b) => b.length - a.length);
  const opened = rows.filter((r) => r.status === "open").length;
  return (
    <div className="panel" style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <p className="hint" style={{ margin: 0 }}>The same request from several students shows once, with how many asked.</p>
        <div className="lang"><button aria-pressed={show === "open"} onClick={() => setShow("open")}>Open ({opened})</button><button aria-pressed={show === "all"} onClick={() => setShow("all")}>All ({rows.length})</button></div>
      </div>
      {!groups.length ? <p className="hint" style={{ textAlign: "center", padding: 16 }}>{show === "open" ? "No open requests — all caught up." : "No requests yet."}</p> : (
        <div style={{ display: "grid", gap: 10 }}>{groups.map((g) => { const r = g[0]; const q = [r.body, r.course, r.subject, r.year].filter(Boolean).join(" "); return (
          <div key={r.id} className="req-card">
            <div className="req-top">
              <b>{r.subject}{r.year ? ` · ${r.year}` : ""}</b>
              <span className="hint">{g.length > 1 ? <b className="req-n">{g.length} students</b> : "1 student"} · {fmtDate(g[g.length - 1].created_at)}{g.length > 1 ? `–${fmtDate(r.created_at)}` : ""}{r.status !== "open" ? ` · ${r.status === "done" ? "added" : r.status}` : ""}</span>
            </div>
            <dl className="req-meta">
              <div><dt>Board / exam</dt><dd>{r.body || "—"}</dd></div>
              <div><dt>Class / course</dt><dd>{r.course || "—"}</dd></div>
              {r.semester && <div><dt>Semester</dt><dd>{r.semester}</dd></div>}
            </dl>
            {g.filter((x) => x.note).map((x) => <p key={x.id} className="req-note">“{x.note}”</p>)}
            <div className="req-act">
              <a className="btn btn-sm btn-ghost" href={`/papers?q=${encodeURIComponent(q)}`} target="_blank" rel="noopener">Search the site ↗</a>
              {r.status === "open" && ask?.id !== r.id && <><button className="btn btn-sm btn-ok" onClick={() => setAsk({ id: r.id, status: "done", text: "" })}>Mark as added</button>
                <button className="btn btn-sm btn-ghost" onClick={() => setAsk({ id: r.id, status: "dismissed", text: "" })}>Dismiss</button></>}
              {r.status !== "open" && <button className="btn btn-sm btn-ghost" onClick={() => mark(g.map((x) => x.id), "open")}>Reopen</button>}
            </div>
            {r.status !== "open" && (r.paper_id || r.reason) && <p className="hint" style={{ margin: 0 }}>{r.paper_id ? <a href={`/paper/${r.paper_id}`} target="_blank" rel="noopener">The paper ↗</a> : `Reason: ${r.reason}`}</p>}
            {ask?.id === r.id && <form className="req-ask" style={{ display: "grid", gap: 8 }} onSubmit={(e) => { e.preventDefault(); mark(g.map((x) => x.id), ask.status, ask.status === "done" ? { paper: ask.text } : { reason: ask.text }); }}>
              {ask.status === "dismissed" && <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{REASONS.map((x) => <button key={x} type="button" className="btn btn-sm btn-ghost" aria-pressed={ask.text === x} onClick={() => setAsk({ ...ask, text: x })}>{x}</button>)}</div>}
              <input className="input" autoFocus value={ask.text} maxLength={200} onChange={(e) => setAsk({ ...ask, text: e.target.value, err: undefined })}
                placeholder={ask.status === "done" ? "Paste the paper's link (so the student can open it) — optional" : "Why — the student sees this (optional)"} />
              {ask.err && <p className="hint" style={{ margin: 0, color: "#B42318" }}>{ask.err}</p>}
              <div style={{ display: "flex", gap: 8 }}><button className={`btn btn-sm ${ask.status === "done" ? "btn-ok" : ""}`}>{ask.status === "done" ? "Mark as added" : "Dismiss"}</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => setAsk(null)}>Cancel</button></div>
            </form>}
          </div>); })}</div>
      )}
    </div>
  );
}
