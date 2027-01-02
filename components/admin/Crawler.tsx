"use client";
import { db } from "@/lib/db/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { client } from "@/lib/authClient";
import { fileUrl } from "@/lib/util";
import { ensureHuman } from "../Turnstile";
import { removePaperFiles } from "@/lib/clientFiles";
import type { PaperContent } from "@/lib/rebuild/types";
import type { Paper } from "@/lib/types";
import PaperDoc from "../PaperDoc";
import { ScanDoc } from "../PaperViews";
import { capCount, capLabel, Msg, fetchAll, fmtDate, fmtDateTime, label, LangSelect, type Body, type Program, type Subject } from "./shared";

// Admin preview of a stored PDF (crawler finds aren't public, so they open through a short admin-only link).
export async function previewFile(path: string) {
  if (!path.startsWith("r2/")) { window.open(fileUrl(path), "_blank", "noopener"); return; }
  const w = window.open("about:blank", "_blank");
  const sb = client; const token = (await sb.auth.getSession())?.data.session?.access_token || "";
  await ensureHuman();
  const r = await fetch("/api/storage/presign", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ path, get: true }) });
  const j = (await r.json().catch(() => ({}))) as { url?: string };
  if (j.url && w) w.location.href = j.url; else w?.close();
}

// First page of a stored PDF as a small picture, made only when the card scrolls into view (owners and admins;
// anyone else, or any failure, keeps the plain "Open PDF" tile). Rendered from R2 on the server, no D1 reads.
const thumbs = new Map<string, Promise<string>>();
function Thumb({ path }: { path: string }) {
  const ref = useRef<HTMLButtonElement>(null); const [src, setSrc] = useState("");
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return; io.disconnect();
      if (!thumbs.has(path)) thumbs.set(path, (async () => {
        const tok = (await client.auth.getSession())?.data.session?.access_token || "";
        const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}`, "x-quiet": "1" }, body: JSON.stringify({ action: "thumb", path }) });
        const j = (await r.json().catch(() => ({}))) as { image?: string };
        return r.ok && j.image ? `data:image/jpeg;base64,${j.image}` : "";
      })().catch(() => ""));
      thumbs.get(path)!.then(setSrc);
    }, { rootMargin: "200px" });
    io.observe(el); return () => io.disconnect();
  }, [path]);
  return <button ref={ref} type="button" className={`ii-pdf${src ? " has" : ""}`} onClick={() => previewFile(path)} aria-label="Open the PDF">{src && <img src={src} alt="" />}<span>Open PDF</span></button>;
}

type Rule = { match: string; program_id?: string; variant?: string; subject?: string; year?: number | string; language?: string; on?: "url" };
type Source = {
  id?: string; name: string; url: string; body_id: string; default_program_id: string | null; link_pattern: string; exclude_pattern: string | null;
  follow_pattern: string | null; max_pages: number; program_rules: Rule[]; variant_rules: Rule[]; default_variant: string; default_language: string;
  auto_publish: boolean; auto_create_subjects: boolean; min_year: number | null; enabled: boolean; mode: "file" | "rebuild"; last_run_at?: string | null; last_status?: string | null; ignore_robots?: boolean; permission_note?: string | null;
  row_selector?: string | null; label_selector?: string | null; heading_selector?: string | null; include_pattern?: string | null; subject_rules?: Rule[]; adapter?: string | null;
  rewrite_from?: string | null; rewrite_to?: string | null;
};
type TestRow = { url: string; link_text: string; heading: string; program: string | null; subject: string | null; new_subject: boolean; year: number | null; variant: string; confident: boolean; reason: string };
type TestOut = { note: string; pages: string[]; links: TestRow[]; download?: string };
// what these rules would do to the papers already waiting in the Inbox (lib/crawler/run previewRules)
type TryOut = { checked: number; wouldFile: number; wouldInventSubject: number; stillStuck: number;
  wouldFileExamples: Array<{ link: string; course: string | null; subject: string | null; year: number | null }>;
  wouldInventExamples: Array<{ link: string; subject: string }>;
  stillStuckExamples: Array<{ link: string; why: string }> };
type M = { ok: boolean; t: string } | null;
const BLANK: Source = { name: "", url: "", body_id: "", default_program_id: null, link_pattern: "\\.(pdf|zip)(\\?.*)?$", exclude_pattern: "(answer[ _-]?key|_keys?([/._-]|$)|/keys?/|marking[ _-]?scheme|syllabus|notice|brochure|poster|advertisement|newspaper|report|sample|mock|model[ _-]?paper|expected)", mode: "file",
  follow_pattern: null, max_pages: 1, program_rules: [], variant_rules: [], default_variant: "Main exam", default_language: "English", auto_publish: true, auto_create_subjects: true, min_year: new Date().getFullYear() - 10, enabled: true };

async function runNow(sourceId?: string, discover = true) {
  const sb = client; const { data } = await sb.auth.getSession();
  const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token || ""}` }, body: JSON.stringify({ sourceId, discover }) });
  const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
  return j as { discovered: number; published: number; review: number; skipped: number; errors: number; remaining: number; notes: string[] };
}
// Dry run: what the crawler would find on a source's pages and how it would file each paper. Writes nothing.
async function testNow(source: Source) {
  const sb = client; const { data } = await sb.auth.getSession();
  const { last_run_at, last_status, ...src } = source; void last_run_at; void last_status;
  const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token || ""}` }, body: JSON.stringify({ action: "test", source: src, download: true }) });
  const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
  return j as TestOut;
}

/* ---------------- Sources ---------------- */
// A source's state in plain words, from its last run and its counts
function statusOf(s: Source, c?: Record<string, number>): { k: "ok" | "warn" | "bad" | "off"; t: string } {
  const t = s.last_status || "";
  const why = /403|Access Denied/i.test(t) ? "site blocks us (403)" : /timed out|TIMEOUT/i.test(t) ? "site doesn't answer" : /\b0 paper link/.test(t) ? "no paper links found" : "";
  if (!s.enabled) return { k: "off", t: why ? `Off · ${why}` : "Off" };
  if (/^Error/.test(t)) {
    // A source that has banked thousands of papers and failed this morning looked exactly like one that has never
    // worked at all, which is why the whole crawler seemed to be collapsing when 75 of 106 sources were fine.
    const had = c?.published || 0; const w = why ? why[0].toUpperCase() + why.slice(1) : "Last run failed";
    return had ? { k: "warn", t: `${w} · ${had.toLocaleString("en-IN")} papers already here` } : { k: "bad", t: `${w} · never worked` };
  }
  if (c?.review) return { k: "warn", t: `${c.review.toLocaleString("en-IN")} to check` };
  if (c?.error) return { k: "warn", t: `${c.error} failed` };
  if (!s.last_run_at) return { k: "warn", t: "Not run yet" };
  return { k: "ok", t: "Working" };
}

export function Sources() {
  const sb = client;
  const [rows, setRows] = useState<Source[]>([]); const [bodies, setBodies] = useState<Body[]>([]); const [programs, setPrograms] = useState<Program[]>([]);
  const [edit, setEdit] = useState<Source | null>(null); const [msg, setMsg] = useState<M>(null); const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<Record<string, Record<string, number>>>({});
  const [tested, setTested] = useState<TestOut | null>(null);
  const [tried, setTried] = useState<TryOut | null>(null);
  const [show, setShow] = useState<"all" | "ok" | "look" | "off">("all");
  const load = useCallback(async () => {
    const [s, b] = await Promise.all([fetchAll<Source>(sb, "crawl_sources", "*", "name"), fetchAll<Body>(sb, "bodies")]); setRows(s); setBodies(b);
    const tok = (await sb.auth.getSession()).data.session?.access_token || "";
    const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify({ action: "counts" }) });
    const j = (await r.json().catch(() => ({}))) as { counts?: Record<string, Record<string, number>> }; setCounts(j.counts || {});
  }, [sb]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!edit?.body_id) { setPrograms([]); return; } db.from("programs").select("*").eq("body_id", edit.body_id).order("name").then(({ data }) => setPrograms((data || []) as Program[])); }, [sb, edit?.body_id]);

  const save = async () => {
    if (!edit) return; setMsg(null);
    try { new RegExp(edit.link_pattern); if (edit.exclude_pattern) new RegExp(edit.exclude_pattern); if (edit.follow_pattern) new RegExp(edit.follow_pattern); edit.program_rules.forEach((r) => new RegExp(r.match)); edit.variant_rules.forEach((r) => new RegExp(r.match)); (edit.subject_rules || []).forEach((r) => new RegExp(r.match)); if (edit.include_pattern) new RegExp(edit.include_pattern); if (edit.rewrite_from) new RegExp(edit.rewrite_from); }
    catch (e) { setMsg({ ok: false, t: `Pattern error: ${(e as Error).message}` }); return; }
    const { id, last_run_at, last_status, ...row } = edit; void last_run_at; void last_status;
    const { error } = id ? await db.from("crawl_sources").update(row).eq("id", id) : await db.from("crawl_sources").insert(row);
    setMsg(error ? { ok: false, t: error.message } : { ok: true, t: "Source saved" }); if (!error) { setEdit(null); load(); }
  };
  const del = async (id: string) => { if (!window.confirm("Delete this source? Papers already on the site stay; the daily check of this page stops.")) return; const { error } = await db.from("crawl_sources").delete().eq("id", id); setMsg(error ? { ok: false, t: error.message } : { ok: true, t: "Source deleted" }); setEdit(null); load(); };
  // Keeps running rounds (each ~1 minute on the server) until the queue is empty or "Stop" is pressed.
  const stop = useRef(false);
  const go = async (id?: string) => {
    setBusy(true); setMsg(null); stop.current = false;
    const t = { discovered: 0, published: 0, review: 0, skipped: 0, errors: 0 }; const notes = new Set<string>(); let round = 0, timeouts = 0, failing = 0;
    try {
      for (;;) {
        // a round that runs past the server's 60 s limit comes back as 504; what it filed is saved, so carry on
        let r: Awaited<ReturnType<typeof runNow>>;
        try { r = await runNow(id, round === 0); } catch (e) {
          if (!/HTTP 50[24]/.test((e as Error).message) || ++timeouts > 2) throw e; // 3 timeouts and it stops
          round++; setMsg({ ok: true, t: `Round ${round} ran out of time on the server — carrying on…` }); continue;
        }
        round++;
        t.discovered += r.discovered; t.published += r.published; t.review += r.review; t.skipped += r.skipped; t.errors += r.errors; r.notes.forEach((x) => notes.add(x));
        // round 1 also reads every source's pages, which can use all its time: carry on to filing even if it filed nothing.
        // Stop when a round files nothing (out of time / done) or the crawler stopped to save the day's database reads.
        const saving = r.notes.some((x) => /^Stopped early/.test(x));
        // a round where everything failed (AI out of quota, a broken file): twice in a row and it stops, so it can't
        // spend the server's time all night on the same failures
        failing = r.errors > 0 && r.published + r.review + r.skipped === 0 ? failing + 1 : 0;
        if (failing >= 2) notes.add("Stopped: the last rounds only failed (the AI may be out of quota for today). Try again later");
        const more = r.remaining > 0 && !stop.current && !saving && failing < 2 && round < 100 && (round === 1 || r.published + r.review + r.skipped + r.errors > 0);
        setMsg({ ok: true, t: `Round ${round} · found ${t.discovered} new links · published ${t.published} · ${t.review} for review · ${t.skipped} skipped · ${t.errors} errors · ${r.remaining > 100 ? "100+" : r.remaining} still queued${more ? " — still running, keep this tab open" : ""}${notes.size ? ` · ${[...notes].join("; ")}` : ""}` });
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
  // Try the rules being edited against the papers this source already has waiting, without saving either the rules
  // or the papers. "Test" reads the university's website; this reads the Inbox.
  const runTry = async () => {
    if (!edit?.id) return; setBusy(true); setMsg(null); setTried(null);
    try {
      const tok = (await sb.auth.getSession()).data.session?.access_token || "";
      const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
        body: JSON.stringify({ action: "preview-rules", sourceId: edit.id, program_rules: edit.program_rules, subject_rules: edit.subject_rules || [] }) });
      const j = (await r.json().catch(() => ({}))) as TryOut & { error?: string };
      if (!r.ok || j.error) throw new Error(j.error || `Error ${r.status}`);
      setTried(j); setMsg({ ok: j.wouldFile > 0, t: `${j.wouldFile.toLocaleString("en-IN")} of ${j.checked.toLocaleString("en-IN")} would be filed. Nothing was changed.` });
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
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
              <input className="input" style={{ maxWidth: 90 }} inputMode="numeric" value={r.year === undefined ? "" : String(r.year)} placeholder="Year" title="Year for papers this rule matches: a number, $1 (from the pattern), or 0 = not known" onChange={(e) => set({ variant_rules: edit!.variant_rules.map((x, k) => { if (k !== i) return x; const v = e.target.value.trim(); const { year: _y, ...rest } = x; return /^\d{1,4}$/.test(v) ? { ...rest, year: Number(v) } : /^\$\d/.test(v) || /^20\$\d$/.test(v) ? { ...rest, year: v } : rest; }) })} />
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
      <div className="panel" style={{ display: "grid", gap: 12 }}>
        <div className="src-bar">
          <p className="hint" style={{ margin: 0 }}>Add official sites only (boards, NTA, UPSC, IITs, universities). Each source is read once a day; “Run” reads it now.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {busy ? <button className="btn" onClick={() => { stop.current = true; }}>Stop after this round</button> : <button className="btn" onClick={() => go()} title="Read every switched-on source now">Run all now</button>}
            <button className="btn btn-primary" onClick={() => { setEdit({ ...BLANK }); requestAnimationFrame(() => document.getElementById("src-edit")?.scrollIntoView({ behavior: "smooth" })); }}>+ Add source</button></div>
        </div>
        {busy && <div className="run-bar" role="status"><span className="rw-spin sm" /> Running… this can take a few minutes — keep this tab open.</div>}
        <Msg m={msg} keep={busy} />
        {(() => { const all = rows.map((x) => ({ s: x, st: statusOf(x, counts[x.id!]) }));
          const n = (k: string) => all.filter((x) => (k === "look" ? x.st.k === "warn" || x.st.k === "bad" : x.st.k === k)).length;
          const queued = Object.values(counts).reduce((a, c) => a + (c.new || 0), 0);
          const shown = all.filter((x) => show === "all" || (show === "look" ? x.st.k === "warn" || x.st.k === "bad" : x.st.k === show));
          return <>
          <div className="src-stats"><div><b>{n("ok")}</b>Working</div><div><b>{n("look")}</b>Need a look</div><div><b>{n("off")}</b>Off</div><div><b>{queued.toLocaleString("en-IN")}</b>Papers queued</div></div>
          <div className="seg2" role="tablist" aria-label="Show">{([["all", "All"], ["ok", "Working"], ["look", "Need a look"], ["off", "Off"]] as const).map(([k, l]) =>
            <button key={k} role="tab" aria-selected={show === k} onClick={() => setShow(k)}>{l}{k !== "all" && <em>{n(k)}</em>}</button>)}</div>
          <div className="table-wrap"><table className="table src-table2"><thead><tr><th>Source</th><th>Status</th><th className="num">Published</th><th className="num">Queued</th><th>Last run</th><th>On</th><th /></tr></thead><tbody>
          {shown.map(({ s, st }) => (
            <tr key={s.id} className={s.enabled ? "" : "off"}>
              <td><b>{s.name}</b><div className="hint">{bodyName(s.body_id)} · <a href={s.url} target="_blank" rel="noopener">{s.url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}</a>{s.ignore_robots && <span title={s.permission_note || ""}> · ✓ owner permission</span>}</div></td>
              <td><span className={`st st-${st.k}`} title={s.last_status || ""}><i />{st.t}</span></td>
              <td className="num">{counts[s.id!] ? (counts[s.id!].published || 0).toLocaleString("en-IN") : "…"}</td>
              <td className="num">{counts[s.id!] ? (counts[s.id!].new || 0).toLocaleString("en-IN") : "…"}</td>
              <td className="hint" title={s.last_status || ""}>{s.last_run_at ? fmtDateTime(s.last_run_at) : "Never"}</td>
              <td><button className="toggle" role="switch" aria-checked={s.enabled} aria-label={`${s.name} on`} onClick={async () => { const { error } = await db.from("crawl_sources").update({ enabled: !s.enabled }).eq("id", s.id!); if (error) setMsg({ ok: false, t: error.message }); else { setRows((x) => x.map((y) => (y.id === s.id ? { ...y, enabled: !s.enabled } : y))); setMsg({ ok: true, t: `${s.name} switched ${s.enabled ? "off" : "on"}` }); } }} /></td>
              <td><div className="src-act"><button className="btn btn-sm" disabled={busy || !s.enabled} onClick={() => go(s.id)}>Run</button><button className="btn btn-sm btn-ghost" onClick={() => { setEdit(s); requestAnimationFrame(() => document.getElementById("src-edit")?.scrollIntoView({ behavior: "smooth" })); }}>Edit</button></div></td>
            </tr>))}
          </tbody></table></div></>; })()}
        {!rows.length && <p className="hint">No sources yet. Add one above.</p>}
      </div>

      {edit && (
        <div className="panel form-grid" id="src-edit">
          <div className="full"><h2 style={{ fontSize: "1.2rem", margin: 0 }}>{edit.id ? `Edit ${edit.name}` : "New source"}</h2></div>
          <div className="field"><label>Name</label><input className="input" value={edit.name} onChange={(e) => set({ name: e.target.value })} placeholder="CBSE question papers" /></div>
          <div className="field"><label>Page URL</label><input className="input" value={edit.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://www.cbse.gov.in/cbsenew/question-paper.html" /></div>
          <div className="field"><label>Board / exam</label><div className="select"><select value={edit.body_id} onChange={(e) => set({ body_id: e.target.value, default_program_id: null, program_rules: [] })}><option value="">Choose…</option>{bodies.map((b) => <option key={b.id} value={b.id}>{label(b)}</option>)}</select></div></div>
          <div className="field"><label>Default class / course</label><div className="select"><select value={edit.default_program_id || ""} onChange={(e) => set({ default_program_id: e.target.value || null })}><option value="">Use rules below</option>{programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div></div>
          {rulesEditor("program_rules")}
          {rulesEditor("variant_rules")}
          {rulesEditor("subject_rules")}
          <div className="field"><label>Default session</label><input className="input" value={edit.default_variant} onChange={(e) => set({ default_variant: e.target.value })} /></div>
          <div className="field"><label>Language</label><LangSelect value={edit.default_language} onChange={(v) => set({ default_language: v })} /></div>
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
          {/* a site that links a page per paper whose PDF sits at a predictable address: the link is rewritten, so the paper page is never fetched */}
          <div className="field"><label>Rewrite the paper address (optional)</label><input className="input" value={edit.rewrite_from || ""} onChange={(e) => set({ rewrite_from: e.target.value || null })} placeholder="e.g. (/papers/[^?]+)\.html$" /></div>
          <div className="field"><label>…to</label><input className="input" value={edit.rewrite_to || ""} onChange={(e) => set({ rewrite_to: e.target.value || null })} placeholder="e.g. $1.pdf" /></div>
          <label className="check"><input type="checkbox" checked={edit.auto_publish} onChange={(e) => set({ auto_publish: e.target.checked })} /> Publish confident matches automatically</label>
          <label className="check"><input type="checkbox" checked={edit.auto_create_subjects} onChange={(e) => set({ auto_create_subjects: e.target.checked })} /> Create new subjects when the name is clear</label>
          <label className="check"><input type="checkbox" checked={edit.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> Enabled</label>
          {/* only for a site whose owner gave permission in writing: it is what lets this source past the site's robots.txt */}
          <label className="check"><input type="checkbox" checked={!!edit.ignore_robots} onChange={(e) => set({ ignore_robots: e.target.checked })} /> The owner gave permission (skip robots.txt)</label>
          {edit.ignore_robots && <div className="field full"><label>Who gave permission, and when</label><input className="input" value={edit.permission_note || ""} onChange={(e) => set({ permission_note: e.target.value || null })} placeholder="e.g. email from the site owner, 3 Nov 2026" /></div>}
          <div className="full" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button className="btn btn-primary" onClick={save} disabled={!edit.name || !edit.url || !edit.body_id}>Save source</button>{(!edit.name || !edit.url || !edit.body_id) && <span className="hint" style={{ alignSelf: "center" }}>Still needed: {[!edit.name && "name", !edit.url && "page link", !edit.body_id && "board / university (add it in Catalog first if it isn’t listed)"].filter(Boolean).join(", ")}</span>}<button className="btn" disabled={busy || !edit.url || !edit.body_id} onClick={runTest}>Test (saves nothing)</button>{edit.id && <button className="btn" disabled={busy} onClick={runTry} title="Run these rules over the papers already waiting. Nothing is saved.">Try on the waiting papers</button>}<button className="btn" onClick={() => { setEdit(null); setTested(null); setTried(null); }}>Cancel</button>{edit.id && <button className="btn btn-ghost btn-danger" onClick={() => del(edit.id!)}>Delete source</button>}</div>
          {tested && <div className="full table-wrap"><table className="table"><thead><tr><th>Paper</th><th>Class / course</th><th>Subject</th><th>Year</th><th>Session</th><th></th></tr></thead><tbody>
            {tested.links.slice(0, 400).map((l) => <tr key={l.url}><td><a href={l.url} target="_blank" rel="noopener">{l.link_text || l.url.split("/").pop()}</a><br /><span className="hint">{l.heading}</span></td><td>{l.program || "—"}</td><td>{l.subject || "—"}{l.subject && l.new_subject ? <span className="hint"> (new)</span> : null}</td><td>{l.year ?? "—"}</td><td>{l.variant}</td><td>{l.confident ? "✓ auto" : <span className="hint">Inbox: {l.reason}</span>}</td></tr>)}
          </tbody></table>{tested.links.length > 400 && <p className="hint">Showing 400 of {tested.links.length}.</p>}</div>}
          {tried && <div className="full" style={{ display: "grid", gap: 12 }}>
            <div className="src-stats">
              <div><b>{tried.wouldFile.toLocaleString("en-IN")}</b>Would be filed</div>
              <div><b>{tried.wouldInventSubject.toLocaleString("en-IN")}</b>Would invent a subject</div>
              <div><b>{tried.stillStuck.toLocaleString("en-IN")}</b>Would still need checking</div>
              <div><b>{tried.checked.toLocaleString("en-IN")}</b>Looked at</div>
            </div>
            {tried.wouldInventSubject > 0 && <p className="hint" role="alert">A paper no rule matched keeps its whole link text as the subject, paper code and all. Filing these would add subjects like the ones below to the catalogue for good — write a rule that matches them first.</p>}
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Paper</th><th>What would happen</th></tr></thead>
              <tbody>
                {tried.wouldFileExamples.map((x, i) => <tr key={`f${i}`}><td>{x.link}</td>
                  <td>✓ {[x.course || "no course", x.subject || "no subject", x.year ?? "no year"].join(" · ")}</td></tr>)}
                {tried.wouldInventExamples.map((x, i) => <tr key={`n${i}`}><td>{x.link}</td>
                  <td>⚠ new subject &ldquo;{x.subject}&rdquo;</td></tr>)}
                {tried.stillStuckExamples.map((x, i) => <tr key={`s${i}`}><td>{x.link}</td>
                  <td><span className="hint">stays: {x.why}</span></td></tr>)}
              </tbody></table></div>
            <p className="hint">Nothing was saved. Save the source to keep these rules; the papers are then filed when you press Re-check in Papers to check.</p>
          </div>}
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
const STATUSES = [["review", "To review"], ["error", "Errors"], ["skipped", "Skipped"], ["published", "Published"], ["rejected", "Rejected"]] as const;
const PAGE = 10;

// "UG-7-SEM-HINDI-MN-4-2025.pdf" → "UG 7 SEM Hindi MN 4 2025"
const prettyTitle = (raw: string) => {
  let t = raw.replace(/\.pdf$/i, "").trim();
  if (/[-_]/.test(t) && t === t.toUpperCase()) t = t.replace(/[-_]+/g, " ").toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(/\b(Ug|Pg|Mn|Mj|Mi|Sem|Ge|Sec|Aec|Vac|Dse|Cbse|Jac|Ncert|Bsc|Ba|Bcom|Ma|Msc)\b/g, (m) => m.toUpperCase());
  return t;
};
// "https://www.kalindicollege.in/wp-content/uploads/2025/10/B.Voc-2.pdf" → "kalindicollege.in/…/B.Voc-2.pdf"
const shortUrl = (u: string) => { try { const x = new URL(u); const parts = x.pathname.split("/").filter(Boolean); return `${x.hostname.replace(/^www\./, "")}${parts.length > 1 ? "/…" : ""}/${decodeURIComponent(parts.pop() || "")}`; } catch { return u; } };
// a session the crawler left as "Main exam" when the paper clearly says which semester
const ROMAN: Record<string, string> = { i: "1", ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8" };
const guessSession = (it: Item) => {
  const v = it.suggested.variant || "Main exam"; if (v !== "Main exam") return v;
  const text = [it.link_text, it.entry, it.row_text, it.heading, it.url.split("/").pop()].filter(Boolean).join(" ");
  const m = text.match(/\b([1-8])(?:st|nd|rd|th)?[\s_-]*sem(?:ester)?\b/i) || text.match(/\bsem(?:ester)?[\s._-]*([1-8]|i{1,3}|iv|vi{0,3}|v)\b(?![,\d])/i);
  if (!m) return v; const n = ROMAN[m[1].toLowerCase()] || m[1]; return `Semester ${n}`;
};
// "Sanskrit – B.A.(H)/ B.A.(P)/GE/SEC" → "Sanskrit": the part after the dash only lists which courses take the paper
const tidySubject = (n: string) => {
  const m = n.match(/^(.+?)\s+[–—-]\s+(.+)$/);
  return m && /\b(B\.?\s?A|B\.?\s?Sc|B\.?\s?Com|GE|SEC|DSE|AEC|VAC|Hons|\(H\)|\(P\)|Prog)\b/i.test(m[2]) ? m[1].trim() : n;
};

/** start: the source to open on ("__upload" = sent in by people), kept to that one */
export function Inbox({ statuses: only, start = "" }: { statuses?: string[]; start?: string } = {}) {
  const sb = client;
  const [status, setStatusS] = useState(only?.[0] || "review");
  const onlyKey = only?.join(",") || ""; // stable across renders (the array prop is new each time)
  const [orig, setOrig] = useState<Record<string, Draft>>({}); const [hidden, setHidden] = useState<Set<string>>(new Set()); const [from, setFrom] = useState(start); const [page, setPage] = useState(0);
  const [items, setItems] = useState<Item[]>([]); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true); const [msg, setMsg] = useState<M>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [sources, setSources] = useState<{ id: string; name: string; body_id: string; default_language: string }[]>([]);
  const [bodies, setBodies] = useState<Body[]>([]); const [programs, setPrograms] = useState<Program[]>([]); const [subjects, setSubjects] = useState<Subject[]>([]);
  const [draft, setDraft] = useState<Record<string, Draft>>({});
  const listTop = useRef<HTMLDivElement>(null);
  const setStatus = (s: string) => { setStatusS(s); setPage(0); };
  // limit a query to the picked source ("" = all, "__upload" = uploads)
  type Filt = { eq: (c: string, v: string) => unknown; is: (c: string, v: null) => unknown };
  const scoped = useCallback(<Q,>(q: Q): Q => { const f = q as unknown as Filt; return (from === "__upload" ? f.is("source_id", null) : from ? f.eq("source_id", from) : q) as Q; }, [from]);
  // each board's classes and subjects are read once per visit, not again on every Inbox page (each read was ~400 rows)
  const loadedBodies = useRef(new Set<string>());
  const loadBodies = useCallback(async (ids: string[]) => {
    const need = ids.filter((x) => x && !loadedBodies.current.has(x)); if (!need.length) return;
    need.forEach((x) => loadedBodies.current.add(x));
    const { data: ps } = await db.from("programs").select("*").in("body_id", need).order("name");
    const pids = (ps || []).map((p) => (p as Program).id);
    const { data: ss } = pids.length ? await db.from("subjects").select("*").in("program_id", pids).order("name") : { data: [] };
    setPrograms((o) => [...o.filter((x) => !need.includes(x.body_id)), ...((ps || []) as Program[])]);
    setSubjects((o) => [...o.filter((x) => !pids.includes(x.program_id)), ...((ss || []) as Subject[])]);
  }, [sb]);
  const loadCounts = useCallback(async () => {
    // count only the lists this view shows (a count reads every row it counts: "Published" alone is thousands)
    const want = STATUSES.filter(([st]) => !only || only.includes(st));
    const r = await Promise.all(want.map(([st]) => capCount(scoped(db.from("crawl_items").select("id").eq("status", st)))));
    setCounts(Object.fromEntries(want.map(([st], i) => [st, r[i]])));
    window.dispatchEvent(new Event("rw:inbox")); // keep the Inbox number in the menu current
  }, [sb, scoped, onlyKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    setLoading(true);
    // the page itself, and a capped count beside it: an exact count would read every row in the status
    const [{ data }, n] = await Promise.all([
      scoped(db.from("crawl_items").select("*").eq("status", status)).order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1),
      capCount(scoped(db.from("crawl_items").select("id").eq("status", status))),
    ]);
    const its = (data || []) as Item[]; setItems(its); setTotal(n);
    const src = sources.length ? sources : await fetchAll<{ id: string; name: string; body_id: string; default_language: string }>(sb, "crawl_sources", "id,name,body_id,default_language", "name");
    if (!sources.length) setSources(src);
    if (!bodies.length) setBodies(await fetchAll<Body>(sb, "bodies"));
    const bodyOf = (i: Item) => (i.source_id ? src.find((s) => s.id === i.source_id)?.body_id : i.suggested.body_id) || "";
    await loadBodies([...new Set(its.map(bodyOf))]);
    const drafts = (Object.fromEntries(its.map((i) => { const name = i.suggested.subject_name ? tidySubject(i.suggested.subject_name) : ""; return [i.id, {
      body_id: bodyOf(i) || (i.suggested.new_body ? "__new" : ""),
      program_id: i.suggested.program_id || (i.suggested.program_name ? "__new" : ""), newProgram: i.suggested.program_name || "",
      subject: i.suggested.subject_id || (name ? "__new" : ""), newName: name,
      year: String(i.suggested.year || ""), variant: guessSession(i) }]; }))) as Record<string, Draft>;
    setDraft(drafts); setOrig(drafts); setHidden(new Set());
    setLoading(false);
  }, [sb, status, page, scoped, loadBodies]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadCounts(); }, [loadCounts]);
  useEffect(() => { setPage(0); }, [from]);
  const src = (id: string | null) => sources.find((s) => s.id === id);
  const set = (id: string, p: Partial<Draft>) => setDraft((d) => ({ ...d, [id]: { ...d[id], ...p } }));
  const titleOf = (it: Item) => prettyTitle(it.row_text?.split(" · ")[0] || it.link_text || it.entry || it.url.split("/").pop() || "Untitled");

  // after an item is handled: say what happened, update the numbers, and move to the next item
  const done = (it: Item, what: string) => {
    const idx = items.findIndex((x) => x.id === it.id); const left = items.filter((x) => x.id !== it.id);
    setItems(left); setTotal((t) => Math.max(0, t - 1)); setMsg({ ok: true, t: `${what}: ${titleOf(it)}` }); loadCounts();
    if (!left.length) { load(); return; }
    const next = left[Math.min(idx, left.length - 1)];
    requestAnimationFrame(() => document.getElementById(`inbox-${next.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  // raw: file the original PDF as it came and leave the AI's typing out of it — for a paper the reader made a mess
  // of, where the scan itself is better than the text. The paper is still filed under a board, course, subject and
  // year; it just has no typed questions, so it won't be searchable by question and Revi can't read it.
  const approve = async (it: Item, raw = false): Promise<true | string> => { // true, or what went wrong
    const d = draft[it.id];
    if (!d?.body_id || !d.program_id || !d.year || !(d.subject && (d.subject !== "__new" || d.newName.trim())) || (d.program_id === "__new" && !d.newProgram.trim())) return "Pick board, class/course, subject and year first.";
    if (!it.file_path && !it.content) return "This item has no downloaded file. Use Retry.";
    if (raw && !it.file_path) return "There is no original file here — only typed text. Use Publish.";
    let body_id = d.body_id;
    if (body_id === "__new") {
      const nb = it.suggested.new_body; if (!nb) return "Pick a board / university.";
      if (nb.category_id === "universities") await db.from("categories").upsert({ id: "universities", name: "Universities", name_hi: "विश्वविद्यालय", sort: 3 }, { onConflict: "id", ignoreDuplicates: true });
      const { data, error } = await db.from("bodies").upsert({ ...nb, source: "upload" }, { onConflict: "category_id,name" }).select("id").single();
      if (error) return error.message; body_id = data.id;
    }
    let program_id = d.program_id;
    if (program_id === "__new") {
      const { data, error } = await db.from("programs").upsert({ body_id, name: d.newProgram.trim(), level: it.suggested.program_level || "other" }, { onConflict: "body_id,name" }).select("id").single();
      if (error) return error.message; program_id = data.id;
    }
    let subject_id = d.subject;
    if (d.subject === "__new") {
      const { data, error } = await db.from("subjects").upsert({ program_id, name: d.newName.trim() }, { onConflict: "program_id,name" }).select("id").single();
      if (error) return error.message; subject_id = data.id;
    }
    const upload = !it.source_id;
    const language = it.suggested.language || src(it.source_id)?.default_language || "English";
    const fields = { ...(it.content && !raw ? { content: it.content, origin: upload ? "upload" : "third_party", verified: true } : {}), ...(it.file_path ? { file_path: it.file_path, file_size: it.file_size } : {}),
      ...(upload ? { uploaded_by: it.uploaded_by || null } : { source_url: it.url, source_id: it.source_id }) };
    const key = { subject_id, year: Number(d.year), variant: d.variant || "Main exam", language };
    let { data: p, error } = await db.from("papers").insert({ ...key, ...fields }).select("id").single();
    if (error?.code === "23505") { // the paper is already on the site: the version just approved replaces it
      const { data: ex } = await db.from("papers").select("id").match(key).maybeSingle();
      if (ex) ({ data: p, error } = await db.from("papers").update({ ...fields, published: true }).eq("id", ex.id).select("id").single());
    }
    if (error || !p) return error?.message || "Could not save the paper.";
    await db.from("crawl_items").update({ status: "published", paper_id: p.id, updated_at: new Date().toISOString() }).eq("id", it.id);
    return true;
  };
  // Publish: the card folds at once into a one-line "Publishing…" row, then "Published ✓", then goes; if saving
  // fails it opens again with the reason on it
  const [pend, setPend] = useState<Record<string, "busy" | "ok" | { err: string }>>({});
  const publish = async (it: Item, raw = false) => {
    if (pend[it.id] === "busy") return false;
    setPend((m) => ({ ...m, [it.id]: "busy" }));
    const r = await approve(it, raw).catch((e) => (e as Error).message);
    if (r === true) {
      setPend((m) => ({ ...m, [it.id]: "ok" })); setTotal((t) => Math.max(0, t - 1)); window.dispatchEvent(new Event("rw:inbox"));
      setTimeout(() => { setItems((xs) => xs.filter((x) => x.id !== it.id)); setPend((m) => { const n = { ...m }; delete n[it.id]; return n; }); }, 1600);
      return true;
    }
    setPend((m) => ({ ...m, [it.id]: { err: r } })); return false;
  };
  const reject = async (it: Item) => {
    if (it.file_path) await removePaperFiles(sb, [it.file_path]);
    await db.from("crawl_items").update({ status: "rejected", file_path: null, updated_at: new Date().toISOString() }).eq("id", it.id);
    done(it, status === "error" ? "Dismissed" : "Rejected");
  };
  const retry = async (it: Item) => { await db.from("crawl_items").update({ status: "new", reason: null }).eq("id", it.id); done(it, "Queued again for the next run"); };
  const complete = (d?: Draft) => Boolean(d?.body_id && d.program_id && d.year && d.subject && (d.subject !== "__new" || d.newName) && (d.program_id !== "__new" || d.newProgram));
  const scopeName = from === "__upload" ? "uploads" : from ? `“${src(from)?.name || "this source"}”` : "";
  // Rejects every item with this status (and source, if one is picked) — not just the ones on screen — removing stored files.
  const rejectAll = async () => {
    const { count } = await scoped(db.from("crawl_items").select("id", { count: "exact", head: true }).eq("status", status));
    if (!count) return;
    const verb = status === "error" ? "Dismiss" : "Reject";
    if (!window.confirm(`${verb} all ${count} item${count > 1 ? "s" : ""} in “${STATUSES.find(([k]) => k === status)?.[1]}”${scopeName ? ` from ${scopeName}` : ""}?\n\nTheir downloaded files are deleted. This can’t be undone.`)) return;
    setMsg({ ok: true, t: `Working… 0 of ${count}` });
    let n = 0;
    for (;;) {
      const { data, error } = await scoped(db.from("crawl_items").select("id,file_path").eq("status", status)).limit(200);
      if (error) { setMsg({ ok: false, t: error.message }); return; }
      if (!data?.length) break;
      const files = data.map((x) => x.file_path).filter(Boolean) as string[];
      await removePaperFiles(sb, files);
      const { error: e2 } = await db.from("crawl_items").update({ status: "rejected", file_path: null, updated_at: new Date().toISOString() }).in("id", data.map((x) => x.id));
      if (e2) { setMsg({ ok: false, t: e2.message }); return; }
      n += data.length; setMsg({ ok: true, t: `Working… ${n} of ${count}` });
    }
    setMsg({ ok: true, t: `${verb === "Dismiss" ? "Dismissed" : "Rejected"} ${n} item${n === 1 ? "" : "s"}.` }); setPage(0); load(); loadCounts();
  };
  const ready = items.filter((it) => complete(draft[it.id])).length;
  const [bulk, setBulk] = useState<{ done: number; of: number } | null>(null);
  const approveAll = async () => {
    const todo = items.filter((it) => complete(draft[it.id]) && !pend[it.id]); if (!todo.length) return;
    let n = 0, okN = 0; setBulk({ done: 0, of: todo.length });
    const q = [...todo]; const worker = async () => { for (let it = q.shift(); it; it = q.shift()) { if (await publish(it)) okN++; n++; setBulk({ done: n, of: todo.length }); } };
    await Promise.all([worker(), worker(), worker()]);
    await new Promise((r) => setTimeout(r, 1700)); load(); // the page refills from the papers still waiting
    setBulk(null); setMsg({ ok: okN === todo.length, t: `Published ${okN} of ${todo.length}.${okN < todo.length ? " The others show what went wrong on their cards." : ""}` }); loadCounts();
  };
  // One source at once: everything that was recognised and only waits for a yes (the rest stays for a person)
  const publishSource = async () => {
    const waiting = () => db.from("crawl_items").select("id", { count: "exact", head: true }).eq("status", "review").eq("source_id", from).eq("reason", "Waiting for approval");
    const { count } = await waiting(); if (!count) { setMsg({ ok: true, t: `Nothing from ${scopeName} is only waiting for a yes. The rest need a class, subject or year first.` }); return; }
    if (!window.confirm(`Publish ${count} paper${count > 1 ? "s" : ""} from ${scopeName}?\n\nOnly the ones already filed under a class, subject and year. Keep this page open until it's done.`)) return;
    setBulk({ done: 0, of: count }); let n = 0, idle = 0, err = "";
    try {
      for (;;) {
        const { data } = await sb.auth.getSession();
        const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token || ""}` }, body: JSON.stringify({ action: "approve-source", sourceId: from }) });
        const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` })); if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
        n += j.published; setBulk({ done: n, of: count }); if (!j.checked || (!j.published && ++idle > 2)) break; // nothing left, or the ones left can't be published
      }
    } catch (e) { err = (e as Error).message; }
    setBulk(null); setMsg({ ok: !err, t: `Published ${n} of ${count}.${err ? ` Stopped: ${err}. Press it again to carry on.` : n < count ? " The others are already on the site, or show why on their cards." : ""}` }); setPage(0); load(); loadCounts();
  };
  const bodyName = (it: Item, d?: Draft) => { const b = bodies.find((x) => x.id === d?.body_id); return b ? b.short_name || b.name : it.suggested.new_body?.short_name || it.suggested.new_body?.name || src(it.source_id)?.name || "Board"; };
  const [rechecking, setRechecking] = useState(false);
  const recheck = async () => {
    setRechecking(true); setMsg(null);
    try {
      const { data } = await sb.auth.getSession();
      const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token || ""}` }, body: JSON.stringify({ action: "recheck" }) });
      const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
      setMsg({ ok: true, t: `Re-checked ${j.checked}: ${j.published} filed and live, ${j.still} still need you.${j.figures ? ` Diagrams: ${j.figures.fixed} fixed${j.figures.pulled ? `, ${j.figures.pulled} live paper(s) taken offline until checked` : ""}.` : ""}` }); load(); loadCounts();
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setRechecking(false);
  };
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const goPage = (p: number) => { setPage(p); listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const pager = total > PAGE && (
    <div className="pager"><button className="btn btn-sm" disabled={page === 0} onClick={() => goPage(page - 1)}>← Previous</button>
      <span className="hint">{page * PAGE + 1}–{Math.min(total, page * PAGE + PAGE)} of {capLabel(total)}</span>
      <button className="btn btn-sm" disabled={page >= pages - 1} onClick={() => goPage(page + 1)}>Next →</button></div>
  );

  return (
    <div style={{ display: "grid", gap: 12, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <div className="panel inbox-bar">
        {(!only || only.length > 1) && <div className="seg" role="tablist" aria-label="Show">
          {STATUSES.filter(([k]) => !only || only.includes(k)).map(([k, l]) => <button key={k} role="tab" aria-selected={status === k} onClick={() => setStatus(k)}>{l}<em>{counts[k] === undefined ? "…" : capLabel(counts[k])}</em></button>)}
        </div>}
        <div className="inbox-tools">
          {!start && <div className="select inbox-from"><select aria-label="From" value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">From every source</option><option value="__upload">Uploads by students &amp; admins</option>
            {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>}
          {status === "review" && !start && <button className="btn btn-sm" disabled={rechecking} onClick={recheck} title="Sort these papers again with the latest rules — no download, no AI">{rechecking ? "Re-checking…" : "↻ Re-check with rules"}</button>}
          {status === "review" && from && from !== "__upload" && <button className="btn btn-sm" disabled={!!bulk} onClick={publishSource} title="Publishes every paper of this source that was recognised and only waits for approval">{bulk ? `Publishing ${bulk.done} of ${bulk.of}…` : "Publish this whole source"}</button>}
          {status === "review" && ready > 1 && <button className="btn btn-sm btn-primary" disabled={!!bulk} onClick={approveAll} title="Publishes every paper on this page whose fields are all filled in">{bulk ? `Publishing ${bulk.done} of ${bulk.of}…` : `Publish all ${ready} ready`}</button>}
        </div>
      </div>
      <Msg m={msg} />
      <div ref={listTop} data-inbox-top="" />
      {pager}
      {loading && !items.length ? <p className="hint" style={{ textAlign: "center", padding: 20 }}>Loading…</p>
        : !items.length && <div className="panel"><p className="hint" style={{ textAlign: "center", padding: 12 }}>{status === "review" ? "All clear — nothing waiting for you." : "Nothing here."}</p></div>}
      {items.filter((it) => !hidden.has(it.id)).map((it) => { const d = draft[it.id]; const o = orig[it.id];
        const sug = (k: keyof Draft) => (d && o && d[k] && d[k] === o[k] ? " sug" : "");
        const skip = () => setHidden((h) => new Set(h).add(it.id));
        const keys = (e: React.KeyboardEvent) => { if ((e.target as HTMLElement).closest("input,select,textarea,button,a") || status !== "review") return;
          if (e.key === "Enter" && d && complete(d)) { e.preventDefault(); publish(it); } else if (e.key === "s" || e.key === "S") skip(); else if (e.key === "x" || e.key === "X") reject(it); }; const upload = !it.source_id; const subs = subjects.filter((s) => s.program_id === d?.program_id); const progs = programs.filter((p) => p.body_id === d?.body_id);
        const pe = pend[it.id];
        if (pe === "busy" || pe === "ok") return <div key={it.id} className={`panel ii-done${pe === "ok" ? " ok" : ""}`} role="status">{pe === "ok" ? <span>✓ Published <b>{titleOf(it)}</b></span> : <><i className="ii-spin" aria-hidden="true" /><span>Publishing <b>{titleOf(it)}</b>…</span></>}</div>;
        return (
        <div key={it.id} id={`inbox-${it.id}`} className="panel inbox-item ii2" tabIndex={0} onKeyDown={keys} aria-label={titleOf(it)}>
          <div className="ii-side">{it.file_path ? <Thumb path={it.file_path} /> : <span className="ii-pdf none">No file</span>}</div>
          <div className="ii-main">
          <div className="ii-top">
            <div style={{ minWidth: 0 }}><b className="ii-title">{titleOf(it)}</b>
              <div className="hint">{upload ? `Uploaded ${fmtDate(it.created_at)}` : `${src(it.source_id)?.name || "Auto-fetch"}${it.heading ? ` · ${it.heading}` : ""}`}</div>
              {!upload && <a className="hint ii-url" href={it.url} target="_blank" rel="noopener" title={it.url}>{shortUrl(it.url)}</a>}
              {it.reason && <div className="ii-reason"><b>Why it&apos;s here:</b>{" "}{it.reason}</div>}
              {pe && typeof pe === "object" && <div className="ii-err" role="alert">Couldn&apos;t publish: {pe.err}</div>}</div>
            <div className="ii-links">
              
              {!upload && <a className="btn btn-sm btn-ghost" href={it.url} target="_blank" rel="noopener noreferrer">Original ↗</a>}
              {it.paper_id && <a className="btn btn-sm" href={`/paper/${it.paper_id}`} target="_blank" rel="noopener">Open on site</a>}
            </div>
          </div>
          {it.content && (
            <details>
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
              {upload && <div className={`field full${sug("body_id")}`}><label>Board / university / exam</label><div className="select"><select value={d.body_id} onChange={async (e) => { const v = e.target.value; set(it.id, { body_id: v, program_id: it.suggested.program_name ? "__new" : "", subject: d.newName ? "__new" : "" }); if (v && v !== "__new") await loadBodies([v]); }}>
                <option value="">Choose…</option>{it.suggested.new_body && <option value="__new">+ Create: {it.suggested.new_body.name}</option>}{bodies.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{label(b)}</option>)}</select></div></div>}
              <div className={`field${sug("program_id")}`}><label>Class / course</label><div className="select"><select value={d.program_id} onChange={(e) => set(it.id, { program_id: e.target.value, subject: d.newName ? "__new" : "" })}><option value="">Choose…</option>{progs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="__new">+ New course…</option></select></div></div>
              {d.program_id === "__new" && <div className="field"><label>New course name</label><input className="input" value={d.newProgram} onChange={(e) => set(it.id, { newProgram: e.target.value })} placeholder="Class 10, B.A., CGL Tier-I…" /></div>}
              <div className={`field${sug("subject")}`}><label>Subject</label><div className="select"><select value={d.subject} onChange={(e) => set(it.id, { subject: e.target.value })}><option value="">Choose…</option>{subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="__new">+ New subject…</option></select></div></div>
              {d.subject === "__new" && <div className="field"><label>New subject name</label><input className="input" value={d.newName} onChange={(e) => set(it.id, { newName: e.target.value })} /></div>}
              <div className={`field${sug("year")}`}><label>Year</label><input className="input" type="number" inputMode="numeric" value={d.year} onChange={(e) => set(it.id, { year: e.target.value })} /></div>
              <div className={`field${sug("variant")}`}><label>Session</label><input className="input" value={d.variant} onChange={(e) => set(it.id, { variant: e.target.value })} placeholder="Main exam, Semester 3, Supplementary…" /></div>
              <div className="full ii-act"><button className="btn btn-primary" disabled={!complete(d)} onClick={() => publish(it)}>Publish</button>
                {it.file_path && it.content && <button className="btn" disabled={!complete(d)} onClick={() => publish(it, true)} title="File the original PDF and throw away what the AI typed">Publish original only</button>}
                <button className="btn" onClick={skip}>Skip</button><button className="btn btn-ghost btn-danger" onClick={() => reject(it)}>Reject</button>
                <span className="hint ii-keys"><kbd>Enter</kbd> publish · <kbd>S</kbd> skip · <kbd>X</kbd> reject</span>
                {!complete(d) && <span className="hint">Still needed: {[!d.program_id && "class / course", !(d.subject && (d.subject !== "__new" || d.newName)) && "subject", !d.year && "year"].filter(Boolean).join(", ")}</span>}</div>
            </div>
          )}
          {(status === "error" || status === "skipped") && !upload && <div className="ii-act"><button className="btn btn-sm" onClick={() => retry(it)}>Retry</button>{status === "error" && <button className="btn btn-sm btn-ghost" onClick={() => reject(it)}>Dismiss</button>}</div>}
          </div>
        </div>
      ); })}
      {pager}
      {(status === "review" || status === "error") && total > 0 && (
        <div className="danger-zone"><span className="hint">Clear the whole list{scopeName ? ` from ${scopeName}` : ""} at once — every page, not just this one.</span>
          <button className="btn btn-sm btn-ghost btn-danger" onClick={rejectAll}>{status === "error" ? "Dismiss" : "Reject"} all {capLabel(counts[status] ?? total)}…</button></div>
      )}
    </div>
  );
}
