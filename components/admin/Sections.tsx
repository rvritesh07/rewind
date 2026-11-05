"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import readXlsxFile from "read-excel-file";
import { supabase, BUCKET } from "@/lib/supabase";
import { uploadPaperFile, removePaperFiles } from "@/lib/clientFiles";
import { slug, fmtSize } from "@/lib/util";
import { CURRENT_YEAR, YEARS_BACK } from "@/lib/site";
import { Msg, chunk, fetchAll, label, nul, parseCSV, type Body, type Cat, type Program, type Subject } from "./shared";

type M = { ok: boolean; t: string } | null;

/* ---------------- Categories ---------------- */
export function Categories() {
  const sb = supabase()!; const [rows, setRows] = useState<Cat[]>([]); const [msg, setMsg] = useState<M>(null);
  const load = useCallback(() => { fetchAll<Cat>(sb, "categories", "*", "sort").then(setRows).catch((e) => setMsg({ ok: false, t: e.message })); }, [sb]);
  useEffect(load, [load]);
  const add = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const name = String(f.get("name")).trim();
    const id = slug(String(f.get("id") || name)); const { error } = await sb.from("categories").insert({ id, name, name_hi: nul(String(f.get("name_hi"))), sort: Number(f.get("sort") || rows.length + 1) });
    setMsg(error ? { ok: false, t: error.message } : { ok: true, t: `Added ${name}` }); if (!error) { (e.target as HTMLFormElement).reset(); load(); }
  };
  const update = async (c: Cat, patch: Partial<Cat>) => { const { error } = await sb.from("categories").update(patch).eq("id", c.id); setMsg(error ? { ok: false, t: error.message } : { ok: true, t: "Saved" }); load(); };
  return (
    <div className="panel" style={{ display: "grid", gap: 14 }}>
      <div><h2 style={{ fontSize: "1.25rem", margin: 0 }}>Categories</h2><p className="hint">The tabs students see, e.g. School Boards, Entrance Exams, University, Govt Jobs.</p></div>
      <Msg m={msg} />
      <div className="table-wrap"><table className="table"><thead><tr><th>ID</th><th>Name</th><th>Hindi</th><th>Order</th><th>Live</th></tr></thead><tbody>
        {rows.map((c) => (
          <tr key={c.id}><td><code>{c.id}</code></td>
            <td><input className="input" defaultValue={c.name} onBlur={(e) => e.target.value !== c.name && update(c, { name: e.target.value })} /></td>
            <td><input className="input" defaultValue={c.name_hi || ""} onBlur={(e) => e.target.value !== (c.name_hi || "") && update(c, { name_hi: nul(e.target.value) })} /></td>
            <td style={{ width: 90 }}><input className="input" type="number" defaultValue={c.sort} onBlur={(e) => Number(e.target.value) !== c.sort && update(c, { sort: Number(e.target.value) })} /></td>
            <td><button className="toggle" role="switch" aria-checked={c.active} aria-label="Live" onClick={() => update(c, { active: !c.active })} /></td></tr>
        ))}</tbody></table></div>
      <form className="form-grid" onSubmit={add}>
        <div className="field"><label>Name</label><input className="input" name="name" required placeholder="School Boards" /></div>
        <div className="field"><label>Hindi name</label><input className="input" name="name_hi" placeholder="स्कूल बोर्ड" /></div>
        <div className="field"><label>ID (optional)</label><input className="input" name="id" placeholder="school" /></div>
        <div className="field"><label>Order</label><input className="input" name="sort" type="number" /></div>
        <div className="full"><button className="btn btn-primary">Add category</button></div>
      </form>
    </div>
  );
}

/* ---------------- Exam notes ---------------- */
export function Notes() {
  const sb = supabase()!; const [bodies, setBodies] = useState<Body[]>([]); const [rows, setRows] = useState<{ id: string; body_id: string; year: number; note: string; note_hi: string | null }[]>([]); const [msg, setMsg] = useState<M>(null);
  const load = useCallback(async () => { try { setBodies(await fetchAll<Body>(sb, "bodies")); setRows(await fetchAll(sb, "exam_notes", "*", "year")); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); } }, [sb]);
  useEffect(() => { load(); }, [load]);
  const add = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const { error } = await sb.from("exam_notes").upsert({ body_id: String(f.get("body")), year: Number(f.get("year")), note: String(f.get("note")).trim(), note_hi: nul(String(f.get("note_hi"))) }, { onConflict: "body_id,year" });
    setMsg(error ? { ok: false, t: error.message } : { ok: true, t: "Saved" }); if (!error) { (e.target as HTMLFormElement).reset(); load(); }
  };
  const del = async (id: string) => { await sb.from("exam_notes").delete().eq("id", id); load(); };
  const name = (id: string) => { const b = bodies.find((x) => x.id === id); return b ? b.short_name || b.name : "?"; };
  return (
    <div className="panel" style={{ display: "grid", gap: 14 }}>
      <div><h2 style={{ fontSize: "1.25rem", margin: 0 }}>Year notes</h2><p className="hint">Explain missing years in results, e.g. “Exams cancelled because of COVID-19”.</p></div>
      <Msg m={msg} />
      <div className="table-wrap"><table className="table"><tbody>{rows.map((r) => <tr key={r.id}><td><b>{name(r.body_id)}</b></td><td>{r.year}</td><td>{r.note}</td><td><button className="btn btn-sm btn-ghost" onClick={() => del(r.id)}>Delete</button></td></tr>)}</tbody></table></div>
      <form className="form-grid" onSubmit={add}>
        <div className="field"><label>Board / exam</label><div className="select"><select name="body" required>{bodies.map((b) => <option key={b.id} value={b.id}>{label(b)}</option>)}</select></div></div>
        <div className="field"><label>Year</label><input className="input" name="year" type="number" required defaultValue={2021} /></div>
        <div className="field full"><label>Note</label><input className="input" name="note" required /></div>
        <div className="field full"><label>Hindi note (optional)</label><input className="input" name="note_hi" /></div>
        <div className="full"><button className="btn btn-primary">Save note</button></div>
      </form>
    </div>
  );
}

/* ---------------- Import ---------------- */
const TEMPLATES: Record<string, string> = {
  bodies: "category_id,kind,name,short_name,name_hi,conducted_by,state,website",
  programs: "body,name,level,name_hi",
  subjects: "body,program,name,code,name_hi",
};
export function Importer() {
  const sb = supabase()!; const [msg, setMsg] = useState<M>(null); const [busy, setBusy] = useState(false);
  const [cats, setCats] = useState<Cat[]>([]); const [aisheCat, setAisheCat] = useState("");
  useEffect(() => { fetchAll<Cat>(sb, "categories", "*", "sort").then((c) => { setCats(c); setAisheCat(c.find((x) => /univ/i.test(x.id + x.name))?.id || c[0]?.id || ""); }); }, [sb]);

  const bodyIndex = async () => {
    const bs = await fetchAll<Body>(sb, "bodies"); const m = new Map<string, Body>();
    for (const b of bs) { m.set(b.name.toLowerCase(), b); if (b.short_name) m.set(b.short_name.toLowerCase(), b); if (b.aishe_code) m.set(b.aishe_code.toLowerCase(), b); }
    return m;
  };

  const importCSV = async (kind: string, file: File) => {
    setBusy(true); setMsg(null);
    try {
      const rows = parseCSV(await file.text()); if (!rows.length) throw new Error("The file has no rows.");
      let payload: Record<string, unknown>[] = []; const skipped: string[] = [];
      if (kind === "bodies") {
        payload = rows.filter((r) => r.name && r.category_id).map((r) => ({ category_id: r.category_id, kind: r.kind || "board", name: r.name, short_name: nul(r.short_name), name_hi: nul(r.name_hi), conducted_by: nul(r.conducted_by), state: nul(r.state), website: nul(r.website), source: `csv:${file.name}` }));
        for (const c of chunk(payload, 500)) { const { error } = await sb.from("bodies").upsert(c, { onConflict: "category_id,name" }); if (error) throw new Error(error.message); }
      } else {
        const bi = await bodyIndex();
        if (kind === "programs") {
          for (const r of rows) { const b = bi.get((r.body || "").toLowerCase()); if (!b || !r.name) { skipped.push(r.body || "(blank)"); continue; } payload.push({ body_id: b.id, name: r.name, level: nul(r.level), name_hi: nul(r.name_hi) }); }
          for (const c of chunk(payload, 500)) { const { error } = await sb.from("programs").upsert(c, { onConflict: "body_id,name" }); if (error) throw new Error(error.message); }
        } else {
          const progs = await fetchAll<Program>(sb, "programs"); const pi = new Map(progs.map((p) => [`${p.body_id}|${p.name.toLowerCase()}`, p]));
          for (const r of rows) { const b = bi.get((r.body || "").toLowerCase()); const p = b && pi.get(`${b.id}|${(r.program || "").toLowerCase()}`); if (!p || !r.name) { skipped.push(`${r.body} / ${r.program}`); continue; } payload.push({ program_id: p.id, name: r.name, code: nul(r.code), name_hi: nul(r.name_hi) }); }
          for (const c of chunk(payload, 500)) { const { error } = await sb.from("subjects").upsert(c, { onConflict: "program_id,name" }); if (error) throw new Error(error.message); }
        }
      }
      const sk = [...new Set(skipped)];
      setMsg({ ok: true, t: `Imported ${payload.length} ${kind}.${sk.length ? ` Skipped ${skipped.length} rows with unknown parents: ${sk.slice(0, 6).join(", ")}${sk.length > 6 ? "…" : ""}` : ""}` });
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(false);
  };

  // AISHE "All Universities" directory (Ministry of Education). Header row is detected by the "AISHE Code" column.
  // Names in the file are often SHOUTED ("JHARKHAND RAI UNIVERSITY") and a few repeat across states ("Amity University").
  const pretty = (raw: string) => {
    let n = raw.replace(/"/g, "'").replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").trim();
    if (n !== n.toUpperCase()) return n;
    n = n.split(" ").map((w, i) => {
      if (/^\(.*\)$/.test(w) || (/^[A-Z]{2,5}$/.test(w) && !/[AEIOU]/.test(w))) return w; // (RKDF), YBN
      const l = w.toLowerCase(); return i && /^(of|and|the|for|in|at|on|&)$/.test(l) ? l : l.charAt(0).toUpperCase() + l.slice(1);
    }).join(" ");
    return n.replace(/'S\b/g, "'s").replace(/([-.])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  };
  const importAISHE = async (file: File) => {
    setBusy(true); setMsg(null);
    try {
      if (!aisheCat) throw new Error("Create a category for universities first.");
      const sheet = (await readXlsxFile(file)) as unknown[][];
      const hi = sheet.findIndex((r) => r.some((c) => /aishe/i.test(String(c ?? ""))));
      if (hi < 0) throw new Error("Couldn’t find an “AISHE Code” column in this file.");
      const head = sheet[hi].map((c) => String(c ?? "").trim().toLowerCase());
      const col = (...keys: string[]) => head.findIndex((h) => keys.some((k) => h.includes(k)));
      const cCode = col("aishe"), cName = col("name of the institution", "university name", "name"), cState = col("state"), cDist = col("district"), cYear = col("establish"), cType = col("type", "management", "category"), cWeb = col("website");
      if (cName < 0) throw new Error("Couldn’t find the university name column.");
      const rows = sheet.slice(hi + 1).filter((r) => r[cName]);
      const payload = rows.map((r) => ({
        category_id: aisheCat, kind: "university", name: pretty(String(r[cName])), website: cWeb >= 0 ? nul(String(r[cWeb] ?? "")) : null,
        aishe_code: cCode >= 0 ? nul(String(r[cCode] ?? "")) : null, state: cState >= 0 ? nul(String(r[cState] ?? "")) : null, district: cDist >= 0 ? nul(String(r[cDist] ?? "")) : null,
        established: cYear >= 0 && Number(r[cYear]) ? Number(r[cYear]) : null, university_type: cType >= 0 ? nul(String(r[cType] ?? "")) : null, source: `AISHE:${file.name}`,
      }));
      // same name in two states → add the district (or state) so each stays a separate university
      const times = new Map<string, number>(); for (const r of payload) times.set(r.name.toLowerCase(), (times.get(r.name.toLowerCase()) || 0) + 1);
      for (const r of payload) if ((times.get(r.name.toLowerCase()) || 0) > 1) r.name = `${r.name} (${r.district || r.state || r.aishe_code})`;
      // Match existing rows first (by AISHE code, then by name in the same category) so re-imports update instead of clashing.
      const existing = await fetchAll<Body>(sb, "bodies");
      const byCode = new Map(existing.filter((b) => b.aishe_code).map((b) => [b.aishe_code!.toLowerCase(), b]));
      const byName = new Map(existing.filter((b) => b.category_id === aisheCat).map((b) => [b.name.toLowerCase(), b]));
      const seen = new Set<string>(); const updates: Record<string, unknown>[] = []; const inserts: Record<string, unknown>[] = [];
      for (const row of payload) {
        const key = (row.aishe_code || row.name).toLowerCase(); if (seen.has(key)) continue; seen.add(key);
        const hit = (row.aishe_code && byCode.get(row.aishe_code.toLowerCase())) || byName.get(row.name.toLowerCase());
        // a university already on the site keeps the name it has there ("Ranchi University", not "Ranchi University, Ranchi")
        if (hit) updates.push({ ...row, id: hit.id, category_id: hit.category_id, kind: hit.kind, name: hit.name, website: hit.website || row.website }); else inserts.push(row);
      }
      for (const c of chunk(updates, 500)) { const { error } = await sb.from("bodies").upsert(c, { onConflict: "id" }); if (error) throw new Error(error.message); }
      for (const c of chunk(inserts, 500)) { const { error } = await sb.from("bodies").insert(c); if (error) throw new Error(error.message); }
      setMsg({ ok: true, t: `AISHE import done: ${inserts.length} added, ${updates.length} updated. Universities only appear to students once they have papers.` });
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(false);
  };

  const pick = (accept: string, fn: (f: File) => void) => (
    <input type="file" accept={accept} disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) fn(f); e.target.value = ""; }} />
  );
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <Msg m={msg} />{busy && <p className="hint">Importing…</p>}
      <div className="panel" style={{ display: "grid", gap: 10 }}>
        <h2 style={{ fontSize: "1.2rem", margin: 0 }}>Official university list (AISHE)</h2>
        <p className="hint">Download “All Universities” from the AISHE institution directory (Ministry of Education), then upload the .xlsx here. Re-import every year: existing rows are updated by AISHE code, new ones are added.</p>
        <div className="form-grid"><div className="field"><label>Put universities in</label><div className="select"><select value={aisheCat} onChange={(e) => setAisheCat(e.target.value)}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div></div>
          <div className="field"><label>AISHE file (.xlsx)</label>{pick(".xlsx", importAISHE)}</div></div>
      </div>
      {Object.entries(TEMPLATES).map(([k, head]) => (
        <div className="panel" key={k} style={{ display: "grid", gap: 8 }}>
          <h2 style={{ fontSize: "1.2rem", margin: 0, textTransform: "capitalize" }}>Import {k === "bodies" ? "boards / exams / universities" : k === "programs" ? "classes / courses" : "subjects"} (CSV)</h2>
          <p className="hint">Columns: <code>{head}</code>{k !== "bodies" && <> · <code>body</code> matches a short name, full name or AISHE code</>}. Existing rows are updated, not duplicated.</p>
          {pick(".csv,text/csv", (f) => importCSV(k, f))}
        </div>
      ))}
    </div>
  );
}

/* ---------------- Upload papers ---------------- */
type QItem = { key: string; file: File; subject: string; year: string; state: "ready" | "busy" | "done" | "error"; msg?: string; set?: string; from?: string };
// "Mathmatics_Std" → "Mathmatics Std", "341_Typography and Computer Applications (New)" → { name: "Typography and Computer Applications (New)", code: "341" }
const nameFromFile = (stem: string) => {
  const m = stem.match(/^(\d{1,4})[_\s-]+(.+)$/); const raw = (m ? m[2] : stem).replace(/[_]+/g, " ").replace(/\s{2,}/g, " ").trim();
  const name = raw.replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\b(And|Of|In|The|For|With|To)\b/g, (w, _x, i) => (i ? w.toLowerCase() : w))
    .replace(/\bMathmatics\b/i, "Mathematics").replace(/\bStd\b/, "Standard");
  return { name, code: m ? m[1] : "" };
};
const CBSE_SET = /^(\d{1,4}[A-Z]?)[_\s-]+(\d{1,2}|[A-Z])(?:[_\s-]+(\d{1,2}))?[_\s-]+([A-Za-z(].{2,})$/;
const norm = (t: string) => t.toLowerCase().replace(/\.pdf\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
const isSetCode = (stem: string) => /^[\d\s\-_./()a-z]{0,3}[\d][\d\-_./]*[a-z]?$/i.test(stem.trim()) || /^set\b/i.test(stem.trim());
const MAX = 25 * 1024 * 1024;
export function Uploader() {
  const sb = supabase()!;
  const [cats, setCats] = useState<Cat[]>([]); const [bodies, setBodies] = useState<Body[]>([]); const [programs, setPrograms] = useState<Program[]>([]); const [subjects, setSubjects] = useState<Subject[]>([]);
  const [cat, setCat] = useState(""); const [bodyQ, setBodyQ] = useState(""); const [body, setBody] = useState(""); const [program, setProgram] = useState("");
  const [variant, setVariant] = useState("Main exam"); const [language, setLanguage] = useState("English"); const [memory, setMemory] = useState(false); const [solutions, setSolutions] = useState(false);
  const [defYear, setDefYear] = useState(String(CURRENT_YEAR)); const [queue, setQueue] = useState<QItem[]>([]); const [running, setRunning] = useState(false); const [msg, setMsg] = useState<M>(null); const [over, setOver] = useState(false);
  const years = Array.from({ length: YEARS_BACK + 2 }, (_, i) => CURRENT_YEAR - i);

  useEffect(() => { Promise.all([fetchAll<Cat>(sb, "categories", "*", "sort"), fetchAll<Body>(sb, "bodies")]).then(([c, b]) => { setCats(c); setBodies(b); setCat(c[0]?.id || ""); }); }, [sb]);
  useEffect(() => { setProgram(""); if (!body) { setPrograms([]); return; } sb.from("programs").select("*").eq("body_id", body).eq("active", true).order("sort").order("name").then(({ data }) => setPrograms((data || []) as Program[])); }, [sb, body]);
  useEffect(() => { if (!program) { setSubjects([]); return; } sb.from("subjects").select("*").eq("program_id", program).eq("active", true).order("sort").order("name").then(({ data }) => setSubjects((data || []) as Subject[])); }, [sb, program]);
  const bodyOpts = useMemo(() => { const s = bodyQ.toLowerCase(); return bodies.filter((b) => b.category_id === cat && b.active && (!s || `${b.name} ${b.short_name || ""}`.toLowerCase().includes(s))).slice(0, 200); }, [bodies, cat, bodyQ]);

  // Subject from the file name (or the ZIP's name when the PDF inside is only a set code). No AI involved.
  const guess = (name: string, zipName = "") => {
    const base = name.replace(/\.pdf$/i, "").split("/").pop()!; const zbase = zipName.replace(/\.zip$/i, "").split("/").pop()!;
    const y = (base.match(/(19|20)\d{2}/) || zbase.match(/(19|20)\d{2}/))?.[0] || "";
    const setOnly = !!zbase && isSetCode(base.replace(/(19|20)\d{2}/g, ""));
    const src = (setOnly ? zbase : base).replace(/(19|20)\d{2}/g, " ").replace(/\s{2,}/g, " ").trim();
    // CBSE style "30_1_1_Maths Standard" / "430_B-5_Maths Basic for VI": subject code 30, set 30/1/1 → the set is part of the paper, not the subject
    const cb = src.match(CBSE_SET);
    const nf = nameFromFile(cb ? `${cb[1]}_${cb[4].replace(/^\((.*)\)$/, "$1").replace(/\.(?=\s)/g, "")}` : src);
    const code = cb ? cb[1] : nf.code;
    const n = norm(nf.name); const all = norm(src);
    const byCode = code ? subjects.filter((x) => (x.code || "").toLowerCase() === code.toLowerCase()) : [];
    const s = subjects.find((x) => norm(x.name) === n && (!code || !x.code || x.code === code)) // same name
      || [...(byCode.length ? byCode : subjects)].filter((x) => norm(x.name).length > 2 && (` ${all} `).includes(` ${norm(x.name)} `)).sort((a, b) => b.name.length - a.name.length)[0] // longest name inside the file name
      || (byCode.length === 1 ? byCode[0] : undefined);
    const subject = s?.id || (subjects.length === 1 ? subjects[0].id : nf.name.length >= 2 ? `new:${nf.name}|${code}` : "");
    const set = cb ? `Set ${cb[1]}/${cb[2].toUpperCase()}${cb[3] ? `/${cb[3]}` : ""}` : setOnly ? `Set ${base.replace(/^set\s*/i, "")}` : "";
    return { subject, year: y, set };
  };
  const add = async (files: FileList | null) => {
    if (!files) return; setMsg(null);
    const list = Array.from(files); // copy now: the input is cleared right after this call
    const items: QItem[] = [];
    for (const f of list) {
      if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) {
        try {
          const JSZip = (await import("jszip")).default; const zip = await JSZip.loadAsync(f);
          const pdfs = Object.values(zip.files).filter((e) => !e.dir && /\.pdf$/i.test(e.name) && !/(^|\/)(__MACOSX|\.)/.test(e.name));
          if (!pdfs.length) { items.push({ key: `${f.name}-${Math.random()}`, file: f, subject: "", year: defYear, state: "error", msg: "No PDFs inside this ZIP" }); continue; }
          for (const e of pdfs) {
            const blob = await e.async("blob"); const file = new File([blob], e.name.split("/").pop()!, { type: "application/pdf" });
            const g = guess(e.name, f.name);
            items.push({ key: `${f.name}-${e.name}-${Math.random()}`, file, subject: g.subject, year: g.year || defYear, set: g.set, from: f.name, state: file.size > MAX ? "error" : "ready", msg: file.size > MAX ? "Larger than 25 MB" : "" });
          }
        } catch { items.push({ key: `${f.name}-${Math.random()}`, file: f, subject: "", year: defYear, state: "error", msg: "Could not open this ZIP" }); }
        continue;
      }
      const g = guess(f.name); const bad = !/\.pdf$/i.test(f.name) && f.type !== "application/pdf" ? "Not a PDF or ZIP" : f.size > MAX ? "Larger than 25 MB" : "";
      items.push({ key: `${f.name}-${f.size}-${Math.random()}`, file: f, subject: g.subject, year: g.year || defYear, set: g.set, state: bad ? "error" : "ready", msg: bad });
    }
    setQueue((q) => [...q, ...items]);
  };
  // the class/course was picked after the files were added: match the names again
  useEffect(() => { if (!subjects.length) return; setQueue((q) => q.map((it) => (it.state === "ready" && (!it.subject || it.subject.startsWith("new:")) ? { ...it, subject: guess(it.file.name, it.from).subject || it.subject, set: it.set || guess(it.file.name, it.from).set } : it))); }, [subjects]); // eslint-disable-line react-hooks/exhaustive-deps
  const patch = (k: string, p: Partial<QItem>) => setQueue((q) => q.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const b = bodies.find((x) => x.id === body); const pr = programs.find((x) => x.id === program);
  const upload = async () => {
    if (!program) { setMsg({ ok: false, t: "Pick the board/exam and class/course first." }); return; }
    setRunning(true); setMsg(null); let ok = 0; const made = new Map<string, Subject>();
    for (const it of queue.filter((x) => x.state === "ready")) {
      if (!it.subject) { patch(it.key, { state: "error", msg: "Pick a subject" }); continue; }
      let s = subjects.find((x) => x.id === it.subject);
      if (!s && it.subject.startsWith("new:")) {
        const [name, code] = it.subject.slice(4).split("|");
        s = made.get(name.toLowerCase());
        if (!s) {
          const { data, error } = await sb.from("subjects").upsert({ program_id: program, name, ...(code ? { code } : {}) }, { onConflict: "program_id,name" }).select("*").single();
          if (error) { patch(it.key, { state: "error", msg: `New subject: ${error.message}` }); continue; }
          s = data as Subject; made.set(name.toLowerCase(), s);
        }
      }
      if (!s) { patch(it.key, { state: "error", msg: "Pick a subject" }); continue; }
      const v = `${variant.trim() || "Main exam"}${it.set ? ` · ${it.set}` : ""}`;
      patch(it.key, { state: "busy", msg: "Uploading…" });
      const path = `${slug(b?.short_name || b?.name || "body")}/${it.year}/${slug(pr?.name || "")}-${slug(s.code || s.name)}-${slug(v)}-${crypto.randomUUID().slice(0, 8)}.pdf`;
      let stored: string;
      try { stored = await uploadPaperFile(sb, path, it.file); } catch (e) { patch(it.key, { state: "error", msg: (e as Error).message }); continue; }
      const ins = await sb.from("papers").insert({ subject_id: s.id, year: Number(it.year), variant: v, language, memory_based: memory, has_solutions: solutions, file_path: stored, file_size: it.file.size });
      if (ins.error) { await removePaperFiles(sb, [stored]); patch(it.key, { state: "error", msg: ins.error.code === "23505" ? `Already on the site: ${s.name} · ${it.year} · ${v}` : ins.error.message }); continue; }
      ok++; patch(it.key, { state: "done", msg: "Published" });
    }
    if (made.size) setSubjects((o) => [...o, ...[...made.values()].filter((m) => !o.some((x) => x.id === m.id))]);
    setRunning(false); setMsg({ ok: ok > 0, t: ok ? `${ok} paper${ok > 1 ? "s" : ""} published. They are live now.` : "Nothing was uploaded. Check the rows below." });
  };
  const ready = queue.filter((x) => x.state === "ready").length;

  return (
    <div className="panel" style={{ display: "grid", gap: 16 }}>
      <div><h2 style={{ fontSize: "1.25rem", margin: 0 }}>1. Where do these papers belong?</h2><p className="hint">Missing a board, course or subject? Add it in the Catalog tab first.</p></div>
      <div className="form-grid">
        <div className="field"><label>Category</label><div className="select"><select value={cat} onChange={(e) => { setCat(e.target.value); setBody(""); }}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div></div>
        <div className="field"><label>Find board / exam / university</label><input className="input" value={bodyQ} onChange={(e) => setBodyQ(e.target.value)} placeholder="Type to filter…" /></div>
        <div className="field full"><label>Board / exam / university</label><div className="select"><select value={body} onChange={(e) => setBody(e.target.value)}><option value="">Choose…</option>{bodyOpts.map((x) => <option key={x.id} value={x.id}>{label(x)}</option>)}</select></div></div>
        <div className="field"><label>Class / course</label><div className="select"><select value={program} onChange={(e) => setProgram(e.target.value)} disabled={!body}><option value="">{body ? (programs.length ? "Choose…" : "None yet: add in Catalog") : "—"}</option>{programs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div></div>
        <div className="field"><label>Session / shift / term</label><input className="input" value={variant} onChange={(e) => setVariant(e.target.value)} placeholder="Main exam, Session 1, June TEE…" /></div>
        <div className="field"><label>Language</label><input className="input" value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="English, Hindi, Bilingual…" /></div>
        <div className="field"><label>Default year</label><div className="select"><select value={defYear} onChange={(e) => setDefYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select></div></div>
        <label className="check"><input type="checkbox" checked={solutions} onChange={(e) => setSolutions(e.target.checked)} /> Includes solutions / answer key</label>
        <label className="check"><input type="checkbox" checked={memory} onChange={(e) => setMemory(e.target.checked)} /> Memory-based (not an official paper)</label>
      </div>
      <div><h2 style={{ fontSize: "1.25rem", margin: 0 }}>2. Add PDFs</h2><p className="hint">If the file name contains the subject and year (e.g. <code>Physics 2023.pdf</code>), they fill in automatically.</p></div>
      <label className={`drop ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
        <input type="file" accept="application/pdf,.pdf,.zip,application/zip" multiple onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        <b>Tap to choose PDFs or ZIPs, or drop them here</b><span className="hint">No AI used · a ZIP like <code>Mathematics.zip</code> becomes one paper per set · new subjects are created from the names</span>
      </label>
      {queue.length > 0 && <div className="queue">{queue.map((it) => (
        <div className="qrow" key={it.key}>
          <div className="fname" title={it.file.name}>{it.file.name}<br /><span>{fmtSize(it.file.size)}{it.from ? ` · from ${it.from}` : ""}{it.set ? ` · ${it.set}` : ""}</span></div>
          <div className="select"><select aria-label="Subject" value={it.subject} disabled={it.state === "busy" || it.state === "done"} onChange={(e) => patch(it.key, { subject: e.target.value, ...(it.msg === "Pick a subject" ? { state: "ready", msg: "" } : {}) })}>
            <option value="">{subjects.length ? "Subject…" : "Pick a course first"}</option>{it.subject.startsWith("new:") && <option value={it.subject}>+ New: {it.subject.slice(4).split("|")[0]}</option>}{subjects.map((s) => <option key={s.id} value={s.id}>{s.code ? `${s.code} · ` : ""}{s.name}</option>)}</select></div>
          <div className="select"><select aria-label="Year" value={it.year} disabled={it.state === "busy" || it.state === "done"} onChange={(e) => patch(it.key, { year: e.target.value })}>{years.map((y) => <option key={y}>{y}</option>)}</select></div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
            <span className={`status ${it.state === "done" ? "ok" : it.state === "error" ? "err" : it.state === "busy" ? "busy" : ""}`}>{it.msg || "Ready"}</span>
            {it.state !== "busy" && <button className="btn btn-sm btn-ghost" aria-label="Remove" onClick={() => setQueue((q) => q.filter((x) => x.key !== it.key))}>✕</button>}
          </div>
        </div>))}</div>}
      <Msg m={msg} />
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button className="btn btn-primary" onClick={upload} disabled={running || !ready}>{running ? "Uploading…" : `Upload ${ready || ""} paper${ready === 1 ? "" : "s"}`}</button>
        {queue.some((x) => x.state === "done") && <button className="btn" onClick={() => setQueue((q) => q.filter((x) => x.state !== "done"))}>Clear finished</button>}
      </div>
    </div>
  );
}

/* ---------------- Manage papers ---------------- */
type Row = { id: string; year: number; variant: string; language: string; downloads: number; published: boolean; file_path: string; body_short: string; program: string; subject: string };
export function Manager() {
  const sb = supabase()!; const [rows, setRows] = useState<Row[]>([]); const [q, setQ] = useState(""); const [loading, setLoading] = useState(true); const [confirm, setConfirm] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    let query = sb.from("paper_catalog").select("id,year,variant,language,downloads,published,file_path,body_short,program,subject").order("created_at", { ascending: false }).limit(100);
    for (const tk of q.toLowerCase().split(/\s+/).filter(Boolean)) query = query.ilike("search", `%${tk.replace(/[%,()]/g, "")}%`);
    const { data } = await query; setRows((data || []) as Row[]); setLoading(false);
  }, [sb, q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const toggle = async (r: Row) => { const { error } = await sb.from("papers").update({ published: !r.published }).eq("id", r.id); if (!error) setRows((x) => x.map((y) => (y.id === r.id ? { ...y, published: !r.published } : y))); };
  const remove = async (r: Row) => { await removePaperFiles(sb, [r.file_path]); const { error } = await sb.from("papers").delete().eq("id", r.id); if (!error) setRows((x) => x.filter((y) => y.id !== r.id)); setConfirm(null); };
  return (
    <div className="panel">
      <label className="search" style={{ marginBottom: 14 }}><span className="sr">Search</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: cbse 12 physics 2023" /></label>
      <div className="table-wrap"><table className="table"><thead><tr><th>Paper</th><th>Year</th><th>Downloads</th><th>Live</th><th></th></tr></thead><tbody>
        {rows.map((r) => (
          <tr key={r.id}><td><b>{r.body_short} · {r.subject}</b><br /><span className="hint">{r.program} · {r.variant} · {r.language}</span></td><td>{r.year}</td><td>{r.downloads}</td>
            <td><button className="toggle" role="switch" aria-checked={r.published} aria-label="Published" onClick={() => toggle(r)} /></td>
            <td style={{ whiteSpace: "nowrap", textAlign: "right" }}><a className="btn btn-sm btn-ghost" href={`/paper/${r.id}`} target="_blank" rel="noopener">Open</a>
              {confirm === r.id ? <><button className="btn btn-sm btn-danger" onClick={() => remove(r)}>Yes, delete</button><button className="btn btn-sm btn-ghost" onClick={() => setConfirm(null)}>Cancel</button></> : <button className="btn btn-sm btn-ghost" onClick={() => setConfirm(r.id)}>Delete</button>}</td></tr>
        ))}</tbody></table></div>
      {!loading && !rows.length && <p className="hint" style={{ textAlign: "center", padding: 20 }}>No papers found.</p>}
    </div>
  );
}
