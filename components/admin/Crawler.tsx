"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase, fileUrl, BUCKET } from "@/lib/supabase";
import { ensureHuman } from "../Turnstile";
import { removePaperFiles } from "@/lib/clientFiles";
import type { PaperContent } from "@/lib/rebuild/types";
import type { Paper } from "@/lib/types";
import PaperDoc from "../PaperDoc";
import { ScanDoc } from "../PaperViews";
import { Msg, fetchAll, label, type Body, type Program, type Subject } from "./shared";

// Admin preview of a stored PDF (crawler finds aren't public, so they open through a short admin-only link).
async function previewFile(path: string) {
  if (!path.startsWith("r2/")) { window.open(fileUrl(path), "_blank", "noopener"); return; }
  const w = window.open("about:blank", "_blank");
  const sb = supabase(); const token = (await sb?.auth.getSession())?.data.session?.access_token || "";
  await ensureHuman();
  const r = await fetch("/api/storage/presign", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ path, get: true }) });
  const j = (await r.json().catch(() => ({}))) as { url?: string };
  if (j.url && w) w.location.href = j.url; else w?.close();
}

type Rule = { match: string; program_id?: string; variant?: string; subject?: string; year?: number | string; language?: string; on?: "url" };
type Source = {
  id?: string; name: string; url: string; body_id: string; default_program_id: string | null; link_pattern: string; exclude_pattern: string | null;
  follow_pattern: string | null; max_pages: number; program_rules: Rule[]; variant_rules: Rule[]; default_variant: string; default_language: string;
  auto_publish: boolean; auto_create_subjects: boolean; min_year: number | null; enabled: boolean; mode: "file" | "rebuild"; last_run_at?: string | null; last_status?: string | null; ignore_robots?: boolean; permission_note?: string | null;
  row_selector?: string | null; label_selector?: string | null; heading_selector?: string | null; include_pattern?: string | null; subject_rules?: Rule[]; adapter?: string | null;
};
type TestRow = { url: string; link_text: string; heading: string; program: string | null; subject: string | null; new_subject: boolean; year: number | null; variant: string; confident: boolean; reason: string };
type TestOut = { note: string; pages: string[]; links: TestRow[]; download?: string };
type M = { ok: boolean; t: string } | null;
const BLANK: Source = { name: "", url: "", body_id: "", default_program_id: null, link_pattern: "\\.(pdf|zip)(\\?.*)?$", exclude_pattern: "(answer[ _-]?key|_keys?([/._-]|$)|/keys?/|marking[ _-]?scheme|syllabus|notice|brochure|poster|advertisement|newspaper|report|sample|mock|model[ _-]?paper|expected)", mode: "file",
  follow_pattern: null, max_pages: 1, program_rules: [], variant_rules: [], default_variant: "Main exam", default_language: "English", auto_publish: true, auto_create_subjects: true, min_year: new Date().getFullYear() - 10, enabled: true };

async function runNow(sourceId?: string, discover = true) {
  const sb = supabase()!; const { data } = await sb.auth.getSession();
  const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token || ""}` }, body: JSON.stringify({ sourceId, discover }) });
  const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
  return j as { discovered: number; published: number; review: number; skipped: number; errors: number; remaining: number; notes: string[] };
}
// Dry run: what the crawler would find on a source's pages and how it would file each paper. Writes nothing.
async function testNow(source: Source) {
  const sb = supabase()!; const { data } = await sb.auth.getSession();
  const { last_run_at, last_status, ...src } = source; void last_run_at; void last_status;
  const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token || ""}` }, body: JSON.stringify({ action: "test", source: src, download: true }) });
  const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
  return j as TestOut;
}

/* ---------------- Sources ---------------- */
export function Sources() {
  const sb = supabase()!;
  const [rows, setRows] = useState<Source[]>([]); const [bodies, setBodies] = useState<Body[]>([]); const [programs, setPrograms] = useState<Program[]>([]);
  const [edit, setEdit] = useState<Source | null>(null); const [msg, setMsg] = useState<M>(null); const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<Record<string, Record<string, number>>>({});
  const [tested, setTested] = useState<TestOut | null>(null);
  const load = useCallback(async () => {
    const [s, b] = await Promise.all([fetchAll<Source>(sb, "crawl_sources", "*", "name"), fetchAll<Body>(sb, "bodies")]); setRows(s); setBodies(b);
    const c: Record<string, Record<string, number>> = {};
    for (const src of s) { c[src.id!] = {}; for (const st of ["published", "review", "new", "error"]) { const { count } = await sb.from("crawl_items").select("id", { count: "exact", head: true }).eq("source_id", src.id!).eq("status", st); c[src.id!][st] = count || 0; } }
    setCounts(c);
  }, [sb]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!edit?.body_id) { setPrograms([]); return; } sb.from("programs").select("*").eq("body_id", edit.body_id).order("name").then(({ data }) => setPrograms((data || []) as Program[])); }, [sb, edit?.body_id]);

  const save = async () => {
    if (!edit) return; setMsg(null);
    try { new RegExp(edit.link_pattern); if (edit.exclude_pattern) new RegExp(edit.exclude_pattern); if (edit.follow_pattern) new RegExp(edit.follow_pattern); edit.program_rules.forEach((r) => new RegExp(r.match)); edit.variant_rules.forEach((r) => new RegExp(r.match)); (edit.subject_rules || []).forEach((r) => new RegExp(r.match)); if (edit.include_pattern) new RegExp(edit.include_pattern); }
    catch (e) { setMsg({ ok: false, t: `Pattern error: ${(e as Error).message}` }); return; }
    const { id, last_run_at, last_status, ...row } = edit; void last_run_at; void last_status;
    const { error } = id ? await sb.from("crawl_sources").update(row).eq("id", id) : await sb.from("crawl_sources").insert(row);
    setMsg(error ? { ok: false, t: error.message } : { ok: true, t: "Source saved" }); if (!error) { setEdit(null); load(); }
  };
  const del = async (id: string) => { const { error } = await sb.from("crawl_sources").delete().eq("id", id); setMsg(error ? { ok: false, t: error.message } : { ok: true, t: "Source deleted" }); setEdit(null); load(); };
  // Keeps running rounds (each ~1 minute on the server) until the queue is empty or "Stop" is pressed.
  const stop = useRef(false);
  const go = async (id?: string) => {
    setBusy(true); setMsg(null); stop.current = false;
    const t = { discovered: 0, published: 0, review: 0, skipped: 0, errors: 0 }; const notes = new Set<string>(); let round = 0;
    try {
      for (;;) {
        const r = await runNow(id, round === 0); round++;
        t.discovered += r.discovered; t.published += r.published; t.review += r.review; t.skipped += r.skipped; t.errors += r.errors; r.notes.forEach((x) => notes.add(x));
        const more = r.remaining > 0 && !stop.current && round < 300 && r.published + r.review + r.skipped + r.errors > 0;
        setMsg({ ok: true, t: `Round ${round} · found ${t.discovered} new links · published ${t.published} · ${t.review} for review · ${t.skipped} skipped · ${t.errors} errors · ${r.remaining} still queued${more ? " — still running, keep this tab open" : ""}${notes.size ? ` · ${[...notes].join("; ")}` : ""}` });
        if (!more) break;
      }
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(false); load();
  };
  const bodyName = (id: string) => { const b = bodies.find((x) => x.id === id); return b ? b.short_name || b.name : "?"; };
  const set = (p: Partial<Source>) => setEdit((e) => (e ? { ...e, ...p } : e));
  const runTest = async () => {
    if (!edit) return; setBusy(true); setMsg(null); setTested(null);
    try { const t = await testNow(edit); setTested(t); setMsg({ ok: true, t: `${t.note}${t.download ? ` · first file: ${t.download}` : ""}` }); }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(false);
  };
  const rulesEditor = (key: "program_rules" | "variant_rules" | "subject_rules") => (
    <div className="full" style={{ display: "grid", gap: 6 }}>
      <label className="hint">{key === "program_rules" ? "Class/course rules: if the link, its row or heading matches the pattern, use this class/course" : key === "variant_rules" ? "Session rules: if the pattern matches, use this session name ($1 = the first bracket); a year or language here applies to the same papers" : "Subject rules: if the paper's name matches, use this subject name ($1 = the first bracket in the pattern)"}</label>
      {(edit![key] || []).map((r, i) => (
        <div key={i} style={{ display: "flex", gap: 6 }}>
          <input className="input" value={r.match} placeholder={key === "program_rules" ? "e.g. /XII/" : "e.g. COMPTT"} onChange={(e) => set({ [key]: (edit![key] || []).map((x, k) => (k === i ? { ...x, match: e.target.value } : x)) } as Partial<Source>)} />
          {key === "program_rules"
            ? <div className="select" style={{ flex: 1 }}><select value={r.program_id || ""} onChange={(e) => set({ program_rules: edit!.program_rules.map((x, k) => (k === i ? { ...x, program_id: e.target.value } : x)) })}><option value="">Class / course…</option>{programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            : key === "variant_rules" ? <>
              <input className="input" value={r.variant || ""} placeholder="e.g. Compartment" onChange={(e) => set({ variant_rules: edit!.variant_rules.map((x, k) => (k === i ? { ...x, variant: e.target.value } : x)) })} />
              <input className="input" style={{ maxWidth: 90 }} inputMode="numeric" value={r.year === undefined ? "" : String(r.year)} placeholder="Year" title="Year for papers this rule matches: a number, $1 (from the pattern), or 0 = not known (Inbox)" onChange={(e) => set({ variant_rules: edit!.variant_rules.map((x, k) => { if (k !== i) return x; const v = e.target.value.trim(); const { year: _y, ...rest } = x; return /^\d{1,4}$/.test(v) ? { ...rest, year: Number(v) } : /^\$\d/.test(v) || /^20\$\d$/.test(v) ? { ...rest, year: v } : rest; }) })} />
              <input className="input" style={{ maxWidth: 120 }} value={r.language || ""} placeholder="Language" title="Language for papers this rule matches" onChange={(e) => set({ variant_rules: edit!.variant_rules.map((x, k) => { if (k !== i) return x; const { language: _l, ...rest } = x; return e.target.value ? { ...rest, language: e.target.value } : rest; }) })} />
            </>
            : <>
              <input className="input" value={r.subject || ""} placeholder="e.g. Paper $1" onChange={(e) => set({ subject_rules: (edit!.subject_rules || []).map((x, k) => (k === i ? { ...x, subject: e.target.value } : x)) })} />
              <label className="hint" style={{ display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }} title="Test the pattern on the file's address instead of the paper's name"><input type="checkbox" checked={r.on === "url"} onChange={(e) => set({ subject_rules: (edit!.subject_rules || []).map((x, k) => { if (k !== i) return x; const { on: _o, ...rest } = x; return e.target.checked ? { ...rest, on: "url" as const } : rest; }) })} /> address</label>
            </>}
          <button className="btn btn-sm btn-ghost" type="button" onClick={() => set({ [key]: (edit![key] || []).filter((_, k) => k !== i) } as Partial<Source>)}>✕</button>
        </div>
      ))}
      <div><button className="btn btn-sm" type="button" onClick={() => set({ [key]: [...(edit![key] || []), { match: "" }] } as Partial<Source>)}>+ Add rule</button></div>
    </div>
  );

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="panel" style={{ display: "grid", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div><h2 style={{ fontSize: "1.25rem", margin: 0 }}>Official sources</h2><p className="hint">Pages the crawler reads every day. Add official sites only (boards, NTA, UPSC, IITs, universities).</p></div>
          <div style={{ display: "flex", gap: 8 }}>{busy ? <button className="btn" onClick={() => { stop.current = true; }}>Stop after this round</button> : <button className="btn" onClick={() => go()}>Run all now</button>}<button className="btn btn-primary" onClick={() => setEdit({ ...BLANK })}>Add source</button></div>
        </div>
        <Msg m={msg} />
        <div className="table-wrap"><table className="table"><thead><tr><th>Source</th><th>Board / exam</th><th>Published</th><th>Review</th><th>Queued</th><th>Last run</th><th></th></tr></thead><tbody>
          {rows.map((s) => (
            <tr key={s.id}><td><b>{s.name}</b>{!s.enabled && <span className="hint"> (off)</span>}<br /><a className="hint" href={s.url} target="_blank" rel="noopener">{s.url.replace(/^https?:\/\//, "").slice(0, 50)}</a></td>
              <td>{bodyName(s.body_id)}</td><td>{counts[s.id!]?.published ?? "…"}</td><td>{counts[s.id!]?.review ?? "…"}</td><td>{counts[s.id!]?.new ?? "…"}</td>
              <td className="hint">{s.last_run_at ? new Date(s.last_run_at).toLocaleString() : "Never"}<br />{s.last_status}{s.ignore_robots && <><br /><b title={s.permission_note || ""}>✓ Owner permission on record</b></>}</td>
              <td style={{ whiteSpace: "nowrap" }}><button className="btn btn-sm" disabled={busy} onClick={() => go(s.id)}>Run</button><button className="btn btn-sm btn-ghost" onClick={() => setEdit(s)}>Edit</button></td></tr>
          ))}</tbody></table></div>
        {!rows.length && <p className="hint">No sources yet. Add one, or run <code>supabase/starter.sql</code> to load CBSE, UPSC and GATE.</p>}
      </div>

      {edit && (
        <div className="panel form-grid">
          <div className="full"><h2 style={{ fontSize: "1.2rem", margin: 0 }}>{edit.id ? `Edit ${edit.name}` : "New source"}</h2></div>
          <div className="field"><label>Name</label><input className="input" value={edit.name} onChange={(e) => set({ name: e.target.value })} placeholder="CBSE question papers" /></div>
          <div className="field"><label>Page URL</label><input className="input" value={edit.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://www.cbse.gov.in/cbsenew/question-paper.html" /></div>
          <div className="field"><label>Board / exam</label><div className="select"><select value={edit.body_id} onChange={(e) => set({ body_id: e.target.value, default_program_id: null, program_rules: [] })}><option value="">Choose…</option>{bodies.map((b) => <option key={b.id} value={b.id}>{label(b)}</option>)}</select></div></div>
          <div className="field"><label>Default class / course</label><div className="select"><select value={edit.default_program_id || ""} onChange={(e) => set({ default_program_id: e.target.value || null })}><option value="">Use rules below</option>{programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div></div>
          {rulesEditor("program_rules")}
          {rulesEditor("variant_rules")}
          {rulesEditor("subject_rules")}
          <div className="field"><label>Default session</label><input className="input" value={edit.default_variant} onChange={(e) => set({ default_variant: e.target.value })} /></div>
          <div className="field"><label>Language</label><input className="input" value={edit.default_language} onChange={(e) => set({ default_language: e.target.value })} /></div>
          <div className="field"><label>Ignore papers before (year)</label><input className="input" type="number" value={edit.min_year ?? ""} onChange={(e) => set({ min_year: e.target.value ? Number(e.target.value) : null })} /></div>
          <div className="field"><label>Pages to read (follow pagination)</label><input className="input" type="number" min={1} max={50} value={edit.max_pages} onChange={(e) => set({ max_pages: Number(e.target.value) || 1 })} /></div>
          <div className="field full"><label>What this source is</label><div className="select"><select value={edit.mode || "file"} onChange={(e) => set({ mode: e.target.value as Source["mode"] })}>
            <option value="file">Official site — keep the board's PDF</option>
            <option value="rebuild">Other website — retype the questions, never store their file</option>
          </select></div></div>
          <div className="field"><label>Paper link pattern</label><input className="input" value={edit.link_pattern} onChange={(e) => set({ link_pattern: e.target.value })} /></div>
          <div className="field"><label>Ignore links matching</label><input className="input" value={edit.exclude_pattern || ""} onChange={(e) => set({ exclude_pattern: e.target.value || null })} /></div>
          <div className="field full"><label>Only take papers matching (optional — name, row, heading or address)</label><input className="input" value={edit.include_pattern || ""} onChange={(e) => set({ include_pattern: e.target.value || null })} placeholder="e.g. Civil Services|Engineering Services" /></div>
          <div className="field"><label>Row of a paper (CSS, optional)</label><input className="input" value={edit.row_selector || ""} onChange={(e) => set({ row_selector: e.target.value || null })} placeholder="e.g. tr or .release-row" /></div>
          <div className="field"><label>Paper name inside the row (CSS, &amp; = the row)</label><input className="input" value={edit.label_selector || ""} onChange={(e) => set({ label_selector: e.target.value || null })} placeholder="e.g. .release-title" /></div>
          <div className="field"><label>Exam name inside the row (CSS, optional)</label><input className="input" value={edit.heading_selector || ""} onChange={(e) => set({ heading_selector: e.target.value || null })} placeholder="e.g. .release-meta" /></div>
          <div className="field"><label>Site reader</label><div className="select"><select value={edit.adapter || ""} onChange={(e) => set({ adapter: e.target.value || null })}><option value="">Plain links on the page</option><option value="jpsc">JPSC exam form</option><option value="bpsc">BPSC question booklets</option></select></div></div>
          <div className="field full"><label>Follow sub-pages matching (optional)</label><input className="input" value={edit.follow_pattern || ""} onChange={(e) => set({ follow_pattern: e.target.value || null })} placeholder="e.g. [?&]page=\d+" /></div>
          <label className="check"><input type="checkbox" checked={edit.auto_publish} onChange={(e) => set({ auto_publish: e.target.checked })} /> Publish confident matches automatically</label>
          <label className="check"><input type="checkbox" checked={edit.auto_create_subjects} onChange={(e) => set({ auto_create_subjects: e.target.checked })} /> Create new subjects when the name is clear</label>
          <label className="check"><input type="checkbox" checked={edit.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> Enabled</label>
          <div className="full" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button className="btn btn-primary" onClick={save} disabled={!edit.name || !edit.url || !edit.body_id}>Save source</button>{(!edit.name || !edit.url || !edit.body_id) && <span className="hint" style={{ alignSelf: "center" }}>Still needed: {[!edit.name && "name", !edit.url && "page link", !edit.body_id && "board / university (add it in Catalog first if it isn’t listed)"].filter(Boolean).join(", ")}</span>}<button className="btn" disabled={busy || !edit.url || !edit.body_id} onClick={runTest}>Test (saves nothing)</button><button className="btn" onClick={() => { setEdit(null); setTested(null); }}>Cancel</button>{edit.id && <button className="btn btn-ghost btn-danger" onClick={() => del(edit.id!)}>Delete source</button>}</div>
          {tested && <div className="full table-wrap"><table className="table"><thead><tr><th>Paper</th><th>Class / course</th><th>Subject</th><th>Year</th><th>Session</th><th></th></tr></thead><tbody>
            {tested.links.slice(0, 400).map((l) => <tr key={l.url}><td><a href={l.url} target="_blank" rel="noopener">{l.link_text || l.url.split("/").pop()}</a><br /><span className="hint">{l.heading}</span></td><td>{l.program || "—"}</td><td>{l.subject || "—"}{l.subject && l.new_subject ? <span className="hint"> (new)</span> : null}</td><td>{l.year ?? "—"}</td><td>{l.variant}</td><td>{l.confident ? "✓ auto" : <span className="hint">Inbox: {l.reason}</span>}</td></tr>)}
          </tbody></table>{tested.links.length > 400 && <p className="hint">Showing 400 of {tested.links.length}.</p>}</div>}
        </div>
      )}
    </div>
  );
}

/* ---------------- Inbox ---------------- */
type NewBody = { category_id: string; kind: string; name: string; short_name: string | null; name_hi: string | null; state?: string | null };
type Sugg = { body_id?: string | null; new_body?: NewBody | null; program_id?: string | null; program_name?: string | null; program_level?: string; subject_id?: string | null; subject_name?: string | null; year?: number | null; variant?: string; language?: string };
type Item = { id: string; source_id: string | null; url: string; entry: string; link_text: string | null; row_text: string | null; heading: string | null; status: string; reason: string | null; suggested: Sugg; file_path: string | null; file_size: number | null; paper_id: string | null; created_at: string; content?: PaperContent | null; uploaded_by?: string | null };
type Draft = { body_id: string; program_id: string; newProgram: string; subject: string; newName: string; year: string; variant: string };
export function Inbox() {
  const sb = supabase()!;
  const [status, setStatus] = useState("review"); const [items, setItems] = useState<Item[]>([]); const [msg, setMsg] = useState<M>(null);
  const [sources, setSources] = useState<{ id: string; name: string; body_id: string; default_language: string }[]>([]);
  const [bodies, setBodies] = useState<Body[]>([]); const [programs, setPrograms] = useState<Program[]>([]); const [subjects, setSubjects] = useState<Subject[]>([]);
  const [draft, setDraft] = useState<Record<string, Draft>>({});
  const loadBodies = useCallback(async (ids: string[]) => {
    const need = ids.filter(Boolean); if (!need.length) return;
    const { data: ps } = await sb.from("programs").select("*").in("body_id", need).order("name");
    const pids = (ps || []).map((p) => (p as Program).id);
    const { data: ss } = pids.length ? await sb.from("subjects").select("*").in("program_id", pids).order("name") : { data: [] };
    setPrograms((o) => [...o.filter((x) => !need.includes(x.body_id)), ...((ps || []) as Program[])]);
    setSubjects((o) => [...o.filter((x) => !pids.includes(x.program_id)), ...((ss || []) as Subject[])]);
  }, [sb]);
  const load = useCallback(async () => {
    const { data } = await sb.from("crawl_items").select("*").eq("status", status).order("created_at", { ascending: false }).limit(60);
    const its = (data || []) as Item[]; setItems(its);
    const src = await fetchAll<{ id: string; name: string; body_id: string; default_language: string }>(sb, "crawl_sources", "id,name,body_id,default_language", "name"); setSources(src);
    setBodies(await fetchAll<Body>(sb, "bodies"));
    const bodyOf = (i: Item) => (i.source_id ? src.find((s) => s.id === i.source_id)?.body_id : i.suggested.body_id) || "";
    await loadBodies([...new Set([...src.map((s) => s.body_id), ...its.map(bodyOf)])]);
    setDraft(Object.fromEntries(its.map((i) => [i.id, {
      body_id: bodyOf(i) || (i.suggested.new_body ? "__new" : ""),
      program_id: i.suggested.program_id || (i.suggested.program_name ? "__new" : ""), newProgram: i.suggested.program_name || "",
      subject: i.suggested.subject_id || (i.suggested.subject_name ? "__new" : ""), newName: i.suggested.subject_name || "",
      year: String(i.suggested.year || ""), variant: i.suggested.variant || "Main exam" }])));
  }, [sb, status, loadBodies]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { window.dispatchEvent(new Event("rw:inbox")); }, [items]); // keep the Inbox count in the menu current
  const src = (id: string | null) => sources.find((s) => s.id === id);
  const set = (id: string, p: Partial<Draft>) => setDraft((d) => ({ ...d, [id]: { ...d[id], ...p } }));

  const approve = async (it: Item) => {
    const d = draft[it.id];
    if (!d?.body_id || !d.program_id || !d.year || !(d.subject && (d.subject !== "__new" || d.newName.trim())) || (d.program_id === "__new" && !d.newProgram.trim())) { setMsg({ ok: false, t: "Pick board, class/course, subject and year first." }); return false; }
    if (!it.file_path && !it.content) { setMsg({ ok: false, t: "This item has no downloaded file. Use Retry." }); return false; }
    let body_id = d.body_id;
    if (body_id === "__new") {
      const nb = it.suggested.new_body; if (!nb) { setMsg({ ok: false, t: "Pick a board / university." }); return false; }
      if (nb.category_id === "universities") await sb.from("categories").upsert({ id: "universities", name: "Universities", name_hi: "विश्वविद्यालय", sort: 3 }, { onConflict: "id", ignoreDuplicates: true });
      const { data, error } = await sb.from("bodies").upsert({ ...nb, source: "upload" }, { onConflict: "category_id,name" }).select("id").single();
      if (error) { setMsg({ ok: false, t: error.message }); return false; } body_id = data.id;
    }
    let program_id = d.program_id;
    if (program_id === "__new") {
      const { data, error } = await sb.from("programs").upsert({ body_id, name: d.newProgram.trim(), level: it.suggested.program_level || "other" }, { onConflict: "body_id,name" }).select("id").single();
      if (error) { setMsg({ ok: false, t: error.message }); return false; } program_id = data.id;
    }
    let subject_id = d.subject;
    if (d.subject === "__new") {
      const { data, error } = await sb.from("subjects").upsert({ program_id, name: d.newName.trim() }, { onConflict: "program_id,name" }).select("id").single();
      if (error) { setMsg({ ok: false, t: error.message }); return false; } subject_id = data.id;
    }
    const upload = !it.source_id;
    const language = it.suggested.language || src(it.source_id)?.default_language || "English";
    const fields = { ...(it.content ? { content: it.content, origin: upload ? "upload" : "third_party", verified: true } : {}), ...(it.file_path ? { file_path: it.file_path, file_size: it.file_size } : {}),
      ...(upload ? { uploaded_by: it.uploaded_by || null } : { source_url: it.url, source_id: it.source_id }) };
    const key = { subject_id, year: Number(d.year), variant: d.variant || "Main exam", language };
    let { data: p, error } = await sb.from("papers").insert({ ...key, ...fields }).select("id").single();
    if (error?.code === "23505") { // the paper is already on the site: the version just approved replaces it
      const { data: ex } = await sb.from("papers").select("id").match(key).maybeSingle();
      if (ex) ({ data: p, error } = await sb.from("papers").update({ ...fields, published: true }).eq("id", ex.id).select("id").single());
    }
    if (error || !p) { setMsg({ ok: false, t: error?.message || "Could not save the paper." }); return false; }
    await sb.from("crawl_items").update({ status: "published", paper_id: p.id, updated_at: new Date().toISOString() }).eq("id", it.id);
    setItems((x) => x.filter((y) => y.id !== it.id)); return true;
  };
  const reject = async (it: Item) => {
    if (it.file_path) await removePaperFiles(sb, [it.file_path]);
    await sb.from("crawl_items").update({ status: "rejected", file_path: null, updated_at: new Date().toISOString() }).eq("id", it.id);
    setItems((x) => x.filter((y) => y.id !== it.id));
  };
  const retry = async (it: Item) => { await sb.from("crawl_items").update({ status: "new", reason: null }).eq("id", it.id); setItems((x) => x.filter((y) => y.id !== it.id)); setMsg({ ok: true, t: "Queued again for the next run." }); };
  const complete = (d?: Draft) => Boolean(d?.body_id && d.program_id && d.year && d.subject && (d.subject !== "__new" || d.newName) && (d.program_id !== "__new" || d.newProgram));
  // Rejects every item with this status (not just the ones on screen), removing any stored files.
  const rejectAll = async () => {
    const { count } = await sb.from("crawl_items").select("id", { count: "exact", head: true }).eq("status", status);
    if (!count) return;
    if (!window.confirm(`${status === "error" ? "Dismiss" : "Reject"} all ${count} item${count > 1 ? "s" : ""} in “${status}”? This can’t be undone.`)) return;
    setMsg({ ok: true, t: `Working… 0 of ${count}` });
    let done = 0;
    for (;;) {
      const { data, error } = await sb.from("crawl_items").select("id,file_path").eq("status", status).limit(200);
      if (error) { setMsg({ ok: false, t: error.message }); return; }
      if (!data?.length) break;
      const files = data.map((x) => x.file_path).filter(Boolean) as string[];
      await removePaperFiles(sb, files);
      const { error: e2 } = await sb.from("crawl_items").update({ status: "rejected", file_path: null, updated_at: new Date().toISOString() }).in("id", data.map((x) => x.id));
      if (e2) { setMsg({ ok: false, t: e2.message }); return; }
      done += data.length; setMsg({ ok: true, t: `Working… ${done} of ${count}` });
    }
    setItems([]); setMsg({ ok: true, t: `${status === "error" ? "Dismissed" : "Rejected"} ${done} item${done === 1 ? "" : "s"}.` });
  };
  const approveAll = async () => { let n = 0; for (const it of items) if (complete(draft[it.id]) && (await approve(it))) n++; setMsg({ ok: true, t: `Approved ${n} paper(s).` }); };
  const bodyName = (it: Item, d?: Draft) => { const b = bodies.find((x) => x.id === d?.body_id); return b ? b.short_name || b.name : it.suggested.new_body?.short_name || it.suggested.new_body?.name || src(it.source_id)?.name || "Board"; };
  const counts = useMemo(() => items.length, [items]);
  const [rechecking, setRechecking] = useState(false);
  const recheck = async () => {
    setRechecking(true); setMsg(null);
    try {
      const { data } = await sb.auth.getSession();
      const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token || ""}` }, body: JSON.stringify({ action: "recheck" }) });
      const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
      setMsg({ ok: true, t: `Re-checked ${j.checked}: ${j.published} filed and live, ${j.still} still need you.${j.figures ? ` Diagrams: ${j.figures.fixed} fixed${j.figures.pulled ? `, ${j.figures.pulled} live paper(s) taken offline until checked` : ""}.` : ""}` }); load();
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setRechecking(false);
  };

  return (
    <div className="panel" style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div><h2 style={{ fontSize: "1.25rem", margin: 0 }}>Inbox</h2><p className="hint">Papers from Auto-fetch and uploads that couldn’t be filed with confidence. Check, fix, approve.</p></div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {status === "review" && <button className="btn btn-sm" disabled={rechecking} onClick={recheck} title="Sort the papers below again with the latest rules — no download, no AI">{rechecking ? "Re-checking…" : "↻ Re-check with rules"}</button>}
          {["review", "error", "skipped", "published", "rejected"].map((s) => <button key={s} className={`btn btn-sm ${status === s ? "btn-primary" : ""}`} onClick={() => setStatus(s)}>{s}</button>)}
        </div>
      </div>
      <Msg m={msg} />
      {(status === "review" || status === "error") && counts > 0 && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {status === "review" && counts > 1 && <button className="btn" onClick={approveAll}>Approve all with complete details</button>}
        <button className="btn btn-ghost btn-danger" onClick={rejectAll}>{status === "error" ? "Dismiss all" : "Reject all"}</button>
      </div>}
      {!items.length && <p className="hint" style={{ textAlign: "center", padding: 20 }}>Nothing here.</p>}
      {items.map((it) => { const d = draft[it.id]; const upload = !it.source_id; const subs = subjects.filter((s) => s.program_id === d?.program_id); const progs = programs.filter((p) => p.body_id === d?.body_id); return (
        <div key={it.id} style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 14, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <div style={{ minWidth: 0 }}><b>{it.row_text?.split(" · ")[0] || it.link_text || it.entry || "Untitled"}</b>{it.entry && <span className="hint"> · {it.entry}</span>}
              <div className="hint">{upload ? `Uploaded ${new Date(it.created_at).toLocaleDateString()}` : `${src(it.source_id)?.name} · ${it.heading}`}</div>
              {!upload && <div className="hint" style={{ overflowWrap: "anywhere" }}><a href={it.url} target="_blank" rel="noopener">{it.url}</a></div>}
              {it.reason && <div className="hint" style={{ color: "var(--pen)" }}>{it.reason}</div>}</div>
            <div style={{ display: "flex", gap: 6, alignItems: "start" }}>
              {it.file_path && <button type="button" className="btn btn-sm" onClick={() => previewFile(it.file_path!)}>Preview PDF</button>}{it.content && !upload && <a className="btn btn-sm" href={it.url} target="_blank" rel="noopener noreferrer">Original ↗</a>}
              {it.paper_id && <a className="btn btn-sm" href={`/paper/${it.paper_id}`} target="_blank" rel="noopener">Open on site</a>}
            </div>
          </div>
          {it.content && (
            <details style={{ marginTop: 10 }}>
              <summary className="hint" style={{ cursor: "pointer" }}>Rebuilt preview · {it.content.quality?.questions ?? 0} questions · quality {it.content.quality?.score ?? 0}/100{it.content.quality?.notes?.length ? ` · ${it.content.quality.notes.join("; ")}` : ""}</summary>
              <div className="viewer has-doc" style={{ marginTop: 8 }}>
                <PaperDoc c={it.content} p={{ body: bodyName(it, d), body_short: bodyName(it, d), program: "", variant: d?.variant || "", year: Number(d?.year) || 0, subject: d?.newName || it.suggested?.subject_name || "Paper", verified: false } as unknown as Paper} />
              </div>
              {it.content.scan?.length ? <><p className="hint" style={{ margin: "10px 0 6px" }}>Original clean scan · {it.content.scan.length} page(s) · {it.content.scan.reduce((n, x) => n + (x.kb || 0), 0)} KB — admin only, not shown to visitors</p>
                <div className="viewer has-doc"><ScanDoc c={it.content} /></div></> : null}
            </details>
          )}
          {status === "review" && d && (
            <div className="form-grid">
              {upload && <div className="field full"><label>Board / university / exam</label><div className="select"><select value={d.body_id} onChange={async (e) => { const v = e.target.value; set(it.id, { body_id: v, program_id: it.suggested.program_name ? "__new" : "", subject: d.newName ? "__new" : "" }); if (v && v !== "__new") await loadBodies([v]); }}>
                <option value="">Choose…</option>{it.suggested.new_body && <option value="__new">+ Create: {it.suggested.new_body.name}</option>}{bodies.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{label(b)}</option>)}</select></div></div>}
              <div className="field"><label>Class / course</label><div className="select"><select value={d.program_id} onChange={(e) => set(it.id, { program_id: e.target.value, subject: d.newName ? "__new" : "" })}><option value="">Choose…</option>{progs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="__new">+ New course…</option></select></div></div>
              {d.program_id === "__new" && <div className="field"><label>New course name</label><input className="input" value={d.newProgram} onChange={(e) => set(it.id, { newProgram: e.target.value })} placeholder="Class 10, B.A., CGL Tier-I…" /></div>}
              <div className="field"><label>Subject</label><div className="select"><select value={d.subject} onChange={(e) => set(it.id, { subject: e.target.value })}><option value="">Choose…</option>{subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="__new">+ New subject…</option></select></div></div>
              {d.subject === "__new" && <div className="field"><label>New subject name</label><input className="input" value={d.newName} onChange={(e) => set(it.id, { newName: e.target.value })} /></div>}
              <div className="field"><label>Year</label><input className="input" type="number" value={d.year} onChange={(e) => set(it.id, { year: e.target.value })} /></div>
              <div className="field"><label>Session</label><input className="input" value={d.variant} onChange={(e) => set(it.id, { variant: e.target.value })} /></div>
              <div className="full" style={{ display: "flex", gap: 8 }}><button className="btn btn-primary" onClick={async () => { if (await approve(it)) setMsg({ ok: true, t: "Published." }); }}>Approve & publish</button><button className="btn btn-ghost btn-danger" onClick={() => reject(it)}>Reject</button></div>
            </div>
          )}
          {(status === "error" || status === "skipped") && !upload && <div style={{ display: "flex", gap: 8 }}><button className="btn btn-sm" onClick={() => retry(it)}>Retry</button>{status === "error" && <button className="btn btn-sm btn-ghost" onClick={() => reject(it)}>Dismiss</button>}</div>}
        </div>
      ); })}
    </div>
  );
}
