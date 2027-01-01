"use client";
// Upload one PDF that holds many question papers (e.g. every B.A. Honours paper of a year). The server finds where each
// paper starts, cuts the file into single papers and files each under the chosen board / university.
import { useEffect, useState } from "react";
import { client } from "@/lib/authClient";
import { ensureHuman } from "../Turnstile";
import { fetchAll, label, Msg, type Body } from "./shared";

type Res = { zip?: number; parts?: Array<{ from: number; to: number; title: string }>; single?: boolean; checking?: boolean; note?: string; sourceId?: string;
  summary?: { published: number; review: number; skipped: number; errors: number; remaining: number }; error?: string };

export default function CombinedUpload({ initial }: { initial?: File[] } = {}) {
  const sb = client;
  const [bodies, setBodies] = useState<Body[]>([]); const [bodyId, setBodyId] = useState(""); const [file, setFile] = useState<File | null>(initial?.[0] || null);
  const [busy, setBusy] = useState(""); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [res, setRes] = useState<Res | null>(null);
  useEffect(() => { if (sb) fetchAll<Body>(sb, "bodies", "*").then(setBodies).catch(() => {}); }, [sb]);

  const token = async () => (await sb.auth.getSession())?.data.session?.access_token || "";
  const call = async (body: unknown): Promise<Res> => {
    const r = await fetch("/api/admin/bundle", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({ error: `HTTP ${r.status}` }))) as Res; if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`); return j;
  };
  const go = async () => {
    if (!file || !bodyId) return; setMsg(null); setRes(null);
    try {
      setBusy("Uploading the PDF…"); await ensureHuman();
      const name = file.name.replace(/[^\w.\-]+/g, "-").slice(-80);
      const p = await fetch("/api/storage/presign", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` }, body: JSON.stringify({ path: `auto/relay/admin/${Date.now()}-${name}` }) });
      const pj = (await p.json()) as { url?: string; path?: string; fallback?: boolean; error?: string };
      if (!pj.url || !pj.path) throw new Error(pj.error || "Storage is not set up for large uploads");
      const up = await fetch(pj.url, { method: "PUT", body: file, headers: { "content-type": /\.zip$/i.test(file.name) ? "application/zip" : "application/pdf" } }); if (!up.ok) throw new Error(`upload failed (${up.status})`);
      setBusy("Finding the papers inside and filing them… (a few minutes for big files)");
      setRes(await call({ action: "start", path: pj.path, bodyId, name: file.name }));
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy("");
  };
  const more = async () => { if (!res?.sourceId) return; setBusy("Filing the rest…"); try { const r = await call({ action: "continue", sourceId: res.sourceId }); setRes({ ...res, summary: r.summary }); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); } setBusy(""); };

  return (
    <div className="panel" style={{ display: "grid", gap: 14 }}>
      <p className="hint" style={{ margin: 0 }}>For one PDF (or a ZIP of PDFs, even ZIPs inside ZIPs) that holds <b>many papers</b> — for example every subject and semester of a course for one year. Each paper inside is found, cut out and filed on its own (course, semester, subject and year are read from its header). Anything unclear goes to Papers to check as a single paper, never as the whole file.</p>
      <div className="field"><label htmlFor="cb-body">Board / university</label>
        <div className="select"><select id="cb-body" value={bodyId} onChange={(e) => setBodyId(e.target.value)}><option value="">Choose…</option>{bodies.map((b) => <option key={b.id} value={b.id}>{label(b)}</option>)}</select></div></div>
      <div className="field"><label htmlFor="cb-file">Combined PDF, or a ZIP of PDFs</label>
        <input id="cb-file" type="file" accept="application/pdf,.pdf,application/zip,.zip" onChange={(e) => setFile(e.target.files?.[0] || null)} /></div>
      <button className="btn btn-primary" disabled={!!busy || !file || !bodyId} onClick={go}>{busy || "Split and file"}</button>
      <Msg m={msg} />
      {res && <div className="msg ok" style={{ display: "grid", gap: 6 }}>
        {res.single && <span>This PDF holds one paper — filed as usual.</span>}
        {res.checking && <span>{res.note} It is a long scan: the crawler keeps reading it on its next runs, then files each paper.</span>}
        {res.parts && <span><b>{res.parts.length} papers</b> found in the PDF.</span>}
        {res.zip !== undefined && <span><b>{res.zip} PDFs</b> found in the ZIP — each one checked for many papers inside.</span>}
        {res.summary && <span>Published {res.summary.published} · To check {res.summary.review} · Already on the site / skipped {res.summary.skipped}{res.summary.errors ? ` · errors ${res.summary.errors}` : ""}{res.summary.remaining ? ` · ${res.summary.remaining} still waiting` : ""}</span>}
        {res.summary && res.summary.remaining > 0 && <button className="btn btn-sm" disabled={!!busy} onClick={more}>File the rest now</button>}
        {res.parts && <details><summary>Papers found</summary><ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{res.parts.map((p) => <li key={p.from}>Pages {p.from}–{p.to}: {p.title || "(name read when filed)"}</li>)}</ul></details>}
      </div>}
    </div>
  );
}
