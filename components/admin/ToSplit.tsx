"use client";
// Combined PDFs the crawler found (one file holding many papers) wait here instead of being cut up on their own.
// "Split & file" sends one to the combined-PDF splitter: each paper inside is cut out and filed under its source's
// board / university, just like a Combined PDF upload.
import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/db/client";
import { client } from "@/lib/authClient";
import { previewFile } from "./Crawler";
import { fmtDate, Msg } from "./shared";

type Row = { id: string; source_id: string; url: string; entry: string; link_text: string | null; heading: string | null; created_at: string; suggested: { split?: { path: string; pages: number; size: number } } | null };
type Res = { parts?: Array<{ from: number; to: number; title: string }>; single?: boolean; checking?: boolean; note?: string; sourceId?: string;
  summary?: { published: number; review: number; skipped: number; errors: number; remaining: number }; error?: string };

export default function ToSplit() {
  const sb = client;
  const [rows, setRows] = useState<Row[] | null>(null); const [src, setSrc] = useState<Record<string, { name: string; enabled: boolean }>>({});
  const [busy, setBusy] = useState<string>(""); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [res, setRes] = useState<Record<string, Res>>({}); const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await db.from("crawl_items").select("id,source_id,url,entry,link_text,heading,created_at,suggested").eq("status", "split").order("created_at", { ascending: false }).limit(200);
    if (error) { setMsg({ ok: false, t: error.message }); setRows([]); return; }
    const list = (data || []) as Row[]; setRows(list);
    const ids = [...new Set(list.map((r) => r.source_id))];
    if (ids.length) { const { data: s } = await db.from("crawl_sources").select("id,name,enabled").in("id", ids); setSrc(Object.fromEntries(((s || []) as Array<{ id: string; name: string; enabled: boolean }>).map((x) => [x.id, x]))); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const call = async (body: unknown): Promise<Res> => {
    const token = (await sb.auth.getSession())?.data.session?.access_token || "";
    const r = await fetch("/api/admin/bundle", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as Res; if (!r.ok) throw new Error(j.error || `failed (${r.status})`); return j;
  };
  const send = async (r: Row) => {
    setBusy(r.id); setMsg(null);
    try { const j = await call({ action: "item", itemId: r.id }); setRes((x) => ({ ...x, [r.id]: j })); dispatchEvent(new Event("rw:inbox")); }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy("");
  };
  const more = async (id: string) => {
    const sId = res[id]?.sourceId; if (!sId) return; setBusy(id);
    try { const j = await call({ action: "continue", sourceId: sId }); setRes((x) => ({ ...x, [id]: { ...x[id], summary: j.summary } })); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy("");
  };
  const skip = async (r: Row) => {
    if (!window.confirm("Skip this file? It is removed from this list and won't be filed.")) return;
    setBusy(r.id); try { await call({ action: "skip", itemId: r.id }); setRows((x) => (x || []).filter((y) => y.id !== r.id)); dispatchEvent(new Event("rw:inbox")); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy("");
  };
  const sendAll = async () => {
    const todo = shown.filter((r) => !res[r.id] && src[r.source_id]?.enabled);
    if (!todo.length || !window.confirm(`Split and file ${todo.length} combined PDF(s), one after another? Keep this page open.`)) return;
    for (const r of todo) await send(r);
  };

  const shown = (rows || []).filter((r) => !q || `${r.link_text} ${r.heading} ${src[r.source_id]?.name}`.toLowerCase().includes(q.toLowerCase()));
  if (!rows) return <p className="hint">Loading…</p>;
  return (
    <div className="panel" style={{ display: "grid", gap: 12 }}>
      <p className="hint" style={{ margin: 0 }}>Files from Auto-fetch that hold <b>many papers in one PDF</b>. Press <b>Split &amp; file</b>: each paper inside is cut out and filed on its own under that university / board (anything unclear goes to Papers to check). Only the question papers are kept — nothing else is added.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input className="input" style={{ flex: "1 1 200px" }} placeholder="Filter by name or source" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter" />
        <button className="btn btn-sm" onClick={load} disabled={!!busy}>Refresh</button>
        {shown.length > 1 && <button className="btn btn-sm btn-primary" onClick={sendAll} disabled={!!busy}>Split all shown</button>}
      </div>
      <Msg m={msg} />
      {!shown.length ? <p className="hint">Nothing waiting. Combined PDFs the crawler finds will appear here.</p> : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
          {shown.map((r) => { const s = src[r.source_id]; const f = r.suggested?.split; const out = res[r.id]; return (
            <li key={r.id} style={{ border: "1px solid var(--line, #ddd)", borderRadius: 10, padding: 12, display: "grid", gap: 6 }}>
              <b style={{ wordBreak: "break-word" }}>{r.link_text || r.url.split("/").pop()}{r.entry ? ` · ${r.entry.split("/").pop()}` : ""}</b>
              <span className="hint">{s?.name || "Source"}{f ? ` · ${f.pages} pages · ${Math.round(f.size / 1024)} KB` : ""} · found {fmtDate(r.created_at)}{r.heading ? ` · ${r.heading.slice(0, 120)}` : ""}</span>
              {s && !s.enabled && <span className="hint">Its source is switched off in Auto-fetch — switch it on to file these.</span>}
              {!out ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn btn-sm btn-primary" disabled={!!busy || !s?.enabled} onClick={() => send(r)}>{busy === r.id ? "Splitting… (up to 5 min)" : "Split & file"}</button>
                {f && <button className="btn btn-sm" disabled={!!busy} onClick={() => previewFile(f.path)}>Open PDF</button>}
                <a className="btn btn-sm" href={r.url} target="_blank" rel="noopener noreferrer">Original page</a>
                <button className="btn btn-sm" disabled={!!busy} onClick={() => skip(r)}>Skip</button>
              </div> : <div className="msg ok" style={{ display: "grid", gap: 4 }}>
                {out.single && <span>This PDF holds one paper — filed as usual.</span>}
                {out.checking && <span>{out.note} Long scan: the daily crawler keeps reading it, then files each paper.</span>}
                {out.parts && <span><b>{out.parts.length} papers</b> found.</span>}
                {out.summary && <span>Published {out.summary.published} · To check {out.summary.review} · skipped {out.summary.skipped}{out.summary.errors ? ` · errors ${out.summary.errors}` : ""}{out.summary.remaining ? ` · ${out.summary.remaining} still waiting` : ""}</span>}
                {out.summary && out.summary.remaining > 0 && <button className="btn btn-sm" disabled={!!busy} onClick={() => more(r.id)}>{busy === r.id ? "Filing…" : "File the rest now"}</button>}
              </div>}
            </li>); })}
        </ul>)}
    </div>
  );
}
