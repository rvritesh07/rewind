"use client";
// What the AI reviewer (scripts/ai-review.ts) did on its own, newest first, each with Undo: a published paper is taken
// off the site again and the item goes back to "Papers to check", marked so the reviewer leaves it to a person.
import { useCallback, useEffect, useState } from "react";
import Link from "@/components/Link";
import { db } from "@/lib/db/client";
import { fmtDateTime } from "./shared";

type Row = { id: string; status: string; reason: string | null; paper_id: string | null; link_text: string | null; row_text: string | null; url: string; updated_at: string; uploaded_by: string | null };
const WORD: Record<string, string> = { published: "Published", rejected: "Rejected", skipped: "Skipped (copy)" };

export default function AiDone() {
  const [rows, setRows] = useState<Row[] | null>(null); const [busy, setBusy] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await db.from("crawl_items").select("id,status,reason,paper_id,link_text,row_text,url,updated_at,uploaded_by")
      .in("status", ["published", "rejected", "skipped"]).ilike("reason", "AI%").order("updated_at", { ascending: false }).limit(40);
    if (error) setErr(error.message); setRows((data || []) as Row[]);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const undo = async (r: Row) => {
    setBusy(r.id); setErr("");
    if (r.status === "published" && r.paper_id) {
      const { error } = await db.from("papers").update({ published: false }).eq("id", r.paper_id);
      if (error) { setErr(error.message); setBusy(""); return; }
    }
    // "AI checked" keeps the reviewer from deciding it again
    const { error } = await db.from("crawl_items").update({ status: "review", paper_id: null, reason: `AI checked: sent back by an admin · ${(r.reason || "").replace(/^AI( published)?:\s*/, "")}`.slice(0, 300), updated_at: new Date().toISOString() }).eq("id", r.id);
    if (error) setErr(error.message); else { setRows((x) => (x || []).filter((y) => y.id !== r.id)); window.dispatchEvent(new Event("rw:inbox")); }
    setBusy("");
  };
  if (rows === null) return <p className="hint">Loading…</p>;
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {err && <div className="msg err">{err}</div>}
      {!rows.length ? <p className="hint">Nothing yet. The AI reviewer runs once a day, after the crawler.</p> : rows.map((r) => (
        <div key={r.id} className="panel ai-done">
          <div className="ai-done-top"><span className={`ac-st ${r.status === "published" ? "on" : ""}`}>{WORD[r.status] || r.status}</span>{r.uploaded_by && <span className="hint">Student upload</span>}<span className="hint">{fmtDateTime(r.updated_at)}</span></div>
          <b>{(r.row_text?.split(" · ")[0] || r.link_text || r.url.split("/").pop() || "Untitled").slice(0, 140)}</b>
          <span className="hint">{(r.reason || "").replace(/^AI( published)?:\s*/, "")}</span>
          <div className="ai-done-acts">
            {r.status === "published" && r.paper_id && <Link className="btn btn-sm" href={`/paper/${r.paper_id}`} target="_blank">Open</Link>}
            <button className="btn btn-sm" disabled={busy === r.id} onClick={() => undo(r)}>{busy === r.id ? "Undoing…" : "Undo"}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
