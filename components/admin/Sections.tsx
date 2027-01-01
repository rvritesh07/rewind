"use client";
import { db } from "@/lib/db/client";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import readXlsxFile from "read-excel-file";
import { client } from "@/lib/authClient";
import { uploadPaperFile, removePaperFiles } from "@/lib/clientFiles";
import { slug, fmtSize } from "@/lib/util";
import { CURRENT_YEAR, YEARS_BACK } from "@/lib/site";
import { LangSelect, Msg, chunk, fetchAll, fmtDate, goTab, label, nul, parseCSV, type Body, type Cat, type Program, type Subject } from "./shared";

type M = { ok: boolean; t: string } | null;

/* ---------------- Categories ---------------- */
function CatRow({ c, onSave }: { c: Cat; onSave: (patch: Partial<Cat>) => Promise<boolean> }) {
  const [name, setName] = useState(c.name); const [hi, setHi] = useState(c.name_hi || ""); const [sort, setSort] = useState(String(c.sort));
  const [state, setState] = useState<"" | "saving" | "saved">("");
  const dirty = name.trim() !== c.name || (hi.trim() || null) !== (c.name_hi || null) || Number(sort) !== c.sort;
  const save = async () => { if (!dirty || !name.trim()) return; setState("saving"); const ok = await onSave({ name: name.trim(), name_hi: nul(hi), sort: Number(sort) || c.sort }); setState(ok ? "saved" : ""); if (ok) setTimeout(() => setState(""), 2000); };
  return (
    <tr><td><code>{c.id}</code></td>
      <td><input className="input" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} aria-label="Name" /></td>
      <td><input className="input" value={hi} onChange={(e) => setHi(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} aria-label="Hindi name" /></td>
      <td style={{ width: 90 }}><input className="input" type="number" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Order" /></td>
      <td><button className="toggle" role="switch" aria-checked={c.active} aria-label="Shown to students" onClick={() => onSave({ active: !c.active })} /></td>
      <td style={{ width: 110, whiteSpace: "nowrap" }}>{dirty ? <button className="btn btn-sm btn-primary" disabled={state === "saving"} onClick={save}>{state === "saving" ? "Saving…" : "Save"}</button> : state === "saved" ? <span className="saved">Saved ✓</span> : null}</td></tr>
  );
}
export function Categories() {
  const sb = client; const [rows, setRows] = useState<Cat[]>([]); const [msg, setMsg] = useState<M>(null);
  const load = useCallback(() => { fetchAll<Cat>(sb, "categories", "*", "sort").then(setRows).catch((e) => setMsg({ ok: false, t: e.message })); }, [sb]);
  useEffect(load, [load]);
  const add = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const name = String(f.get("name")).trim();
    const id = slug(String(f.get("id") || name)); const { error } = await db.from("categories").insert({ id, name, name_hi: nul(String(f.get("name_hi"))), sort: Number(f.get("sort") || rows.length + 1) });
    setMsg(error ? { ok: false, t: error.message } : { ok: true, t: `Added ${name}` }); if (!error) { (e.target as HTMLFormElement).reset(); load(); }
  };
  const update = async (c: Cat, patch: Partial<Cat>) => {
    const { error } = await db.from("categories").update(patch).eq("id", c.id);
    if (error) { setMsg({ ok: false, t: error.message }); return false; }
    setRows((r) => r.map((x) => (x.id === c.id ? { ...x, ...patch } : x))); if ("active" in patch) setMsg({ ok: true, t: `${c.name} ${patch.active ? "shown to" : "hidden from"} students` }); return true;
  };
  return (
    <div className="panel" style={{ display: "grid", gap: 14 }}>
      <Msg m={msg} />
      <div className="table-wrap"><table className="table"><thead><tr><th>ID</th><th>Name</th><th>Hindi</th><th>Order</th><th>Shown</th><th><span className="sr">Actions</span></th></tr></thead><tbody>
        {rows.map((c) => <CatRow key={c.id + c.name + c.sort} c={c} onSave={(p) => update(c, p)} />)}</tbody></table></div>
      <form className="form-grid add-box" onSubmit={add}>
        <div className="full"><b>Add a category</b></div>
        <div className="field"><label>Name</label><input className="input" name="name" required placeholder="e.g. Coaching Exams" /></div>
        <div className="field"><label>Hindi name</label><input className="input" name="name_hi" placeholder="e.g. कोचिंग परीक्षाएँ" /></div>
        <div className="field"><label>ID (optional)</label><input className="input" name="id" placeholder="made from the name if empty" /></div>
        <div className="field"><label>Order</label><input className="input" name="sort" type="number" placeholder={`e.g. ${rows.length + 1}`} /></div>
        <div className="full"><button className="btn btn-primary">Add category</button></div>
      </form>
    </div>
  );
}

/* ---------------- Exam notes ---------------- */
export function Notes() {
  const sb = client; const [bodies, setBodies] = useState<Body[]>([]); const [cats, setCats] = useState<Cat[]>([]); const [rows, setRows] = useState<{ id: string; body_id: string; year: number; note: string; note_hi: string | null }[]>([]); const [msg, setMsg] = useState<M>(null);
  const [find, setFind] = useState(""); const [bq, setBq] = useState(""); const [body, setBody] = useState(""); const [confirm, setConfirm] = useState<string | null>(null);
  const years = Array.from({ length: YEARS_BACK + 6 }, (_, i) => CURRENT_YEAR - i);
  const load = useCallback(async () => { try { setBodies(await fetchAll<Body>(sb, "bodies")); setCats(await fetchAll<Cat>(sb, "categories", "*", "sort")); setRows(await fetchAll(sb, "exam_notes", "*", "year")); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); } }, [sb]);
  useEffect(() => { load(); }, [load]);
  const add = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); if (!body) { setMsg({ ok: false, t: "Pick a board / exam." }); return; }
    const { error } = await db.from("exam_notes").upsert({ body_id: body, year: Number(f.get("year")), note: String(f.get("note")).trim(), note_hi: nul(String(f.get("note_hi"))) }, { onConflict: "body_id,year" });
    setMsg(error ? { ok: false, t: error.message } : { ok: true, t: "Note saved — students see it on that year’s results." }); if (!error) { (e.target as HTMLFormElement).reset(); setBody(""); setBq(""); load(); }
  };
  const del = async (id: string) => { const { error } = await db.from("exam_notes").delete().eq("id", id); setConfirm(null); setMsg(error ? { ok: false, t: error.message } : { ok: true, t: "Note deleted" }); load(); };
  const name = (id: string) => { const b = bodies.find((x) => x.id === id); return b ? label(b) : "?"; };
  const opts = useMemo(() => { const q = bq.trim().toLowerCase(); return bodies.filter((b) => b.active && (!q || `${b.name} ${b.short_name || ""}`.toLowerCase().includes(q))).sort((a, b) => label(a).localeCompare(label(b))); }, [bodies, bq]);
  const shown = rows.filter((r) => !find.trim() || `${name(r.body_id)} ${r.year} ${r.note}`.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <div className="panel" style={{ display: "grid", gap: 14 }}>
      <Msg m={msg} />
      <form className="form-grid add-box" onSubmit={add}>
        <div className="full"><b>Add or change a note</b> <span className="hint">— one note per board and year; saving again replaces it</span></div>
        <div className="field"><label>Find board / exam</label><input className="input" value={bq} onChange={(e) => setBq(e.target.value)} placeholder="Type to filter, e.g. JAC" /></div>
        <div className="field"><label>Board / exam</label><div className="select"><select value={body} onChange={(e) => setBody(e.target.value)} required><option value="">{opts.length ? `Choose (${opts.length})…` : "No match"}</option>
          {cats.map((c) => { const list = opts.filter((b) => b.category_id === c.id).slice(0, 400); return list.length ? <optgroup key={c.id} label={c.name}>{list.map((b) => <option key={b.id} value={b.id}>{label(b)}</option>)}</optgroup> : null; })}</select></div></div>
        <div className="field"><label>Year</label><div className="select"><select name="year" defaultValue={2021}>{years.map((y) => <option key={y}>{y}</option>)}</select></div></div>
        <div className="field full"><label>Note</label><input className="input" name="note" required placeholder="e.g. Exams were cancelled because of COVID-19" /></div>
        <div className="field full"><label>Hindi note (optional)</label><input className="input" name="note_hi" placeholder="e.g. कोविड-19 के कारण परीक्षा रद्द हुई थी" /></div>
        <div className="full"><button className="btn btn-primary">Save note</button></div>
      </form>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <b>Saved notes ({rows.length})</b>
        {rows.length > 5 && <label className="search" style={{ minWidth: 220 }}><span className="sr">Search notes</span><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search notes…" /></label>}
      </div>
      {!rows.length ? <p className="hint">No notes yet.</p> : (
        <div className="table-wrap"><table className="table"><thead><tr><th>Board / exam</th><th>Year</th><th>Note</th><th><span className="sr">Actions</span></th></tr></thead><tbody>{shown.map((r) => (
          <tr key={r.id}><td><b>{name(r.body_id)}</b></td><td>{r.year}</td><td>{r.note}{r.note_hi && <><br /><span className="hint">{r.note_hi}</span></>}</td>
            <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>{confirm === r.id ? <><button className="btn btn-sm btn-danger" onClick={() => del(r.id)}>Yes, delete</button><button className="btn btn-sm btn-ghost" onClick={() => setConfirm(null)}>Cancel</button></> : <button className="btn btn-sm btn-ghost" onClick={() => setConfirm(r.id)}>Delete</button>}</td></tr>))}</tbody></table></div>)}
    </div>
  );
}

/* ---------------- Import ---------------- */
const TEMPLATES: Record<string, string> = {
  bodies: "category_id,kind,name,short_name,name_hi,conducted_by,state,website",
  programs: "body,name,level,name_hi",
  subjects: "body,program,name,code,name_hi",
};
// one example row per sheet, so the downloaded sample shows exactly what goes where
const EXAMPLES: Record<string, string> = {
  bodies: "school,board,Jharkhand Academic Council,JAC,झारखंड अधिविद्य परिषद,,Jharkhand,https://jac.jharkhand.gov.in",
  programs: "JAC,Class 10,school,कक्षा 10",
  subjects: "JAC,Class 10,Mathematics,,गणित",
};
const NEEDED: Record<string, string[]> = { bodies: ["category_id", "name"], programs: ["body", "name"], subjects: ["body", "program", "name"] };
type Pending = { title: string; count: number; head: string[]; sample: string[][]; note?: string; run: () => Promise<void> };
export function Importer() {
  const sb = client; const [msg, setMsg] = useState<M>(null); const [busy, setBusy] = useState(false);
  const [cats, setCats] = useState<Cat[]>([]); const [aisheCat, setAisheCat] = useState("");
  useEffect(() => { fetchAll<Cat>(sb, "categories", "*", "sort").then((c) => { setCats(c); setAisheCat(c.find((x) => /univ/i.test(x.id + x.name))?.id || c[0]?.id || ""); }); }, [sb]);

  const bodyIndex = async () => {
    const bs = await fetchAll<Body>(sb, "bodies"); const m = new Map<string, Body>();
    for (const b of bs) { m.set(b.name.toLowerCase(), b); if (b.short_name) m.set(b.short_name.toLowerCase(), b); if (b.aishe_code) m.set(b.aishe_code.toLowerCase(), b); }
    return m;
  };

  const [pending, setPending] = useState<Pending | null>(null);
  // step 1: read the file and show what would be imported; nothing is written until "Import" is pressed
  const previewCSV = async (kind: string, file: File) => {
    setMsg(null);
    try {
      const rows = parseCSV(await file.text()); if (!rows.length) throw new Error("The file has no rows.");
      const head = Object.keys(rows[0]); const miss = NEEDED[kind].filter((k) => !head.includes(k));
      if (miss.length) throw new Error(`Missing column${miss.length > 1 ? "s" : ""}: ${miss.join(", ")}. Download the sample to see the layout.`);
      setPending({ title: `${file.name} → ${kind === "bodies" ? "boards / exams / universities" : kind === "programs" ? "classes / courses" : "subjects"}`, count: rows.length, head, sample: rows.slice(0, 5).map((r) => head.map((h) => r[h] || "")), run: () => importCSV(kind, file) });
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
  };
  const sampleFile = (kind: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([`\ufeff${TEMPLATES[kind]}\n${EXAMPLES[kind]}\n`], { type: "text/csv" })); a.download = `rewind-${kind}-sample.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const importCSV = async (kind: string, file: File) => {
    setBusy(true); setMsg(null);
    try {
      const rows = parseCSV(await file.text()); if (!rows.length) throw new Error("The file has no rows.");
      let payload: Record<string, unknown>[] = []; const skipped: string[] = [];
      if (kind === "bodies") {
        payload = rows.filter((r) => r.name && r.category_id).map((r) => ({ category_id: r.category_id, kind: r.kind || "board", name: r.name, short_name: nul(r.short_name), name_hi: nul(r.name_hi), conducted_by: nul(r.conducted_by), state: nul(r.state), website: nul(r.website), source: `csv:${file.name}` }));
        for (const c of chunk(payload, 500)) { const { error } = await db.from("bodies").upsert(c, { onConflict: "category_id,name" }); if (error) throw new Error(error.message); }
      } else {
        const bi = await bodyIndex();
        if (kind === "programs") {
          for (const r of rows) { const b = bi.get((r.body || "").toLowerCase()); if (!b || !r.name) { skipped.push(r.body || "(blank)"); continue; } payload.push({ body_id: b.id, name: r.name, level: nul(r.level), name_hi: nul(r.name_hi) }); }
          for (const c of chunk(payload, 500)) { const { error } = await db.from("programs").upsert(c, { onConflict: "body_id,name" }); if (error) throw new Error(error.message); }
        } else {
          const progs = await fetchAll<Program>(sb, "programs"); const pi = new Map(progs.map((p) => [`${p.body_id}|${p.name.toLowerCase()}`, p]));
          for (const r of rows) { const b = bi.get((r.body || "").toLowerCase()); const p = b && pi.get(`${b.id}|${(r.program || "").toLowerCase()}`); if (!p || !r.name) { skipped.push(`${r.body} / ${r.program}`); continue; } payload.push({ program_id: p.id, name: r.name, code: nul(r.code), name_hi: nul(r.name_hi) }); }
          for (const c of chunk(payload, 500)) { const { error } = await db.from("subjects").upsert(c, { onConflict: "program_id,name" }); if (error) throw new Error(error.message); }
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
  const previewAISHE = async (file: File) => {
    setMsg(null);
    try {
      const sheet = (await readXlsxFile(file)) as unknown[][];
      const hi = sheet.findIndex((r) => r.some((c) => /aishe/i.test(String(c ?? ""))));
      if (hi < 0) throw new Error("Couldn’t find an “AISHE Code” column in this file.");
      const head = sheet[hi].map((c) => String(c ?? "").trim());
      const rows = sheet.slice(hi + 1).filter((r) => r.some(Boolean));
      setPending({ title: `${file.name} → ${cats.find((c) => c.id === aisheCat)?.name || "universities"}`, count: rows.length, head: head.slice(0, 6), sample: rows.slice(0, 5).map((r) => r.slice(0, 6).map((c) => String(c ?? ""))),
        note: "Universities already on the site are updated (matched by AISHE code or name); new ones are added.", run: () => importAISHE(file) });
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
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
      for (const c of chunk(updates, 500)) { const { error } = await db.from("bodies").upsert(c, { onConflict: "id" }); if (error) throw new Error(error.message); }
      for (const c of chunk(inserts, 500)) { const { error } = await db.from("bodies").insert(c); if (error) throw new Error(error.message); }
      setMsg({ ok: true, t: `AISHE import done: ${inserts.length} added, ${updates.length} updated. Universities only appear to students once they have papers.` });
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(false);
  };

  const pick = (accept: string, fn: (f: File) => void, text: string) => (
    <label className={`btn file-btn${busy ? " disabled" : ""}`}><input type="file" accept={accept} disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) fn(f); e.target.value = ""; }} />{text}</label>
  );
  const commit = async () => { if (!pending) return; const p = pending; setPending(null); await p.run(); };
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <Msg m={msg} keep={busy} />{busy && <p className="run-bar" role="status"><span className="rw-spin sm" /> Importing… keep this tab open.</p>}
      {pending && (
        <div className="panel preview-box" style={{ display: "grid", gap: 10 }}>
          <b>Check before importing: {pending.title}</b>
          <p className="hint" style={{ margin: 0 }}>{pending.count} row{pending.count === 1 ? "" : "s"} found. First {Math.min(5, pending.count)} shown below.{pending.note ? ` ${pending.note}` : " Rows that already exist are updated, not duplicated."}</p>
          <div className="table-wrap"><table className="table"><thead><tr>{pending.head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{pending.sample.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}>{c || <span className="hint">—</span>}</td>)}</tr>)}</tbody></table></div>
          <div style={{ display: "flex", gap: 8 }}><button className="btn btn-primary" onClick={commit}>Import {pending.count} row{pending.count === 1 ? "" : "s"}</button><button className="btn btn-ghost" onClick={() => setPending(null)}>Cancel</button></div>
        </div>
      )}
      <div className="panel" style={{ display: "grid", gap: 10 }}>
        <h3 className="imp-h">Official university list (AISHE)</h3>
        <p className="hint" style={{ margin: 0 }}>Download “All Universities” from the AISHE institution directory (Ministry of Education), then upload the .xlsx here. Re-import every year: existing rows are updated by AISHE code, new ones are added.</p>
        <div className="form-grid"><div className="field"><label>Put universities in</label><div className="select"><select value={aisheCat} onChange={(e) => setAisheCat(e.target.value)}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div></div>
          <div className="field"><label>AISHE file (.xlsx)</label>{pick(".xlsx", previewAISHE, "Choose .xlsx file…")}</div></div>
      </div>
      {Object.entries(TEMPLATES).map(([k, head]) => (
        <div className="panel" key={k} style={{ display: "grid", gap: 10 }}>
          <h3 className="imp-h">{k === "bodies" ? "Boards, exams and universities" : k === "programs" ? "Classes and courses" : "Subjects"} <span className="hint">(CSV)</span></h3>
          <div className="cols">{head.split(",").map((c) => <span key={c} className={NEEDED[k].includes(c) ? "need" : ""}>{c}</span>)}</div>
          <p className="hint" style={{ margin: 0 }}>Bold columns are required.{k !== "bodies" && <> <b>body</b> can be the short name, full name or AISHE code.</>} Existing rows are updated, not duplicated.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{pick(".csv,text/csv", (f) => previewCSV(k, f), "Choose CSV file…")}<button type="button" className="btn btn-ghost" onClick={() => sampleFile(k)}>Download sample</button></div>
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
export function Uploader({ initial }: { initial?: File[] } = {}) {
  const sb = client;
  const [cats, setCats] = useState<Cat[]>([]); const [bodies, setBodies] = useState<Body[]>([]); const [programs, setPrograms] = useState<Program[]>([]); const [subjects, setSubjects] = useState<Subject[]>([]);
  const [cat, setCat] = useState(""); const [bodyQ, setBodyQ] = useState(""); const [body, setBody] = useState(""); const [program, setProgram] = useState("");
  const [variant, setVariant] = useState("Main exam"); const [language, setLanguage] = useState("English"); const [memory, setMemory] = useState(false); const [solutions, setSolutions] = useState(false);
  const [defYear, setDefYear] = useState(String(CURRENT_YEAR)); const [queue, setQueue] = useState<QItem[]>([]); const [running, setRunning] = useState(false); const [msg, setMsg] = useState<M>(null); const [over, setOver] = useState(false);
  const years = Array.from({ length: YEARS_BACK + 2 }, (_, i) => CURRENT_YEAR - i);

  useEffect(() => { Promise.all([fetchAll<Cat>(sb, "categories", "*", "sort"), fetchAll<Body>(sb, "bodies")]).then(([c, b]) => { setCats(c); setBodies(b); setCat(c[0]?.id || ""); }); }, [sb]);
  useEffect(() => { setProgram(""); if (!body) { setPrograms([]); return; } db.from("programs").select("*").eq("body_id", body).eq("active", true).order("sort").order("name").then(({ data }) => setPrograms((data || []) as Program[])); }, [sb, body]);
  useEffect(() => { if (!program) { setSubjects([]); return; } db.from("subjects").select("*").eq("program_id", program).eq("active", true).order("sort").order("name").then(({ data }) => setSubjects((data || []) as Subject[])); }, [sb, program]);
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
  const handed = useRef(false);
  useEffect(() => { if (!initial?.length || handed.current) return; handed.current = true; const dt = new DataTransfer(); initial.forEach((f) => dt.items.add(f)); void add(dt.files); }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  // the class/course was picked after the files were added: match the names again
  useEffect(() => { if (!subjects.length) return; setQueue((q) => q.map((it) => (it.state === "ready" && (!it.subject || it.subject.startsWith("new:")) ? { ...it, subject: guess(it.file.name, it.from).subject || it.subject, set: it.set || guess(it.file.name, it.from).set } : it))); }, [subjects]); // eslint-disable-line react-hooks/exhaustive-deps
  const patch = (k: string, p: Partial<QItem>) => setQueue((q) => q.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const b = bodies.find((x) => x.id === body); const pr = programs.find((x) => x.id === program);
  const upload = async () => {
    if (!program) { setMsg({ ok: false, t: "Pick the board/exam and class/course first." }); return; }
    setRunning(true); setMsg(null); let ok = 0; const made = new Map<string, Subject>(); const todo: { it: QItem; s: Subject }[] = [];
    for (const it of queue.filter((x) => x.state === "ready")) {
      if (!it.subject) { patch(it.key, { state: "error", msg: "Pick a subject" }); continue; }
      let s = subjects.find((x) => x.id === it.subject);
      if (!s && it.subject.startsWith("new:")) {
        const [name, code] = it.subject.slice(4).split("|");
        s = made.get(name.toLowerCase());
        if (!s) {
          const { data, error } = await db.from("subjects").upsert({ program_id: program, name, ...(code ? { code } : {}) }, { onConflict: "program_id,name" }).select("*").single();
          if (error) { patch(it.key, { state: "error", msg: `New subject: ${error.message}` }); continue; }
          s = data as Subject; made.set(name.toLowerCase(), s);
        }
      }
      if (!s) { patch(it.key, { state: "error", msg: "Pick a subject" }); continue; }
      todo.push({ it, s });
    }
    // the subjects are settled one by one above (a new one is made once); the files then go up four at a time
    const one = async ({ it, s }: { it: QItem; s: Subject }) => {
      const v = `${variant.trim() || "Main exam"}${it.set ? ` · ${it.set}` : ""}`;
      patch(it.key, { state: "busy", msg: "Uploading…" });
      const path = `${slug(b?.short_name || b?.name || "body")}/${it.year}/${slug(pr?.name || "")}-${slug(s.code || s.name)}-${slug(v)}-${crypto.randomUUID().slice(0, 8)}.pdf`;
      let stored: string;
      try { stored = await uploadPaperFile(sb, path, it.file); } catch (e) { patch(it.key, { state: "error", msg: (e as Error).message }); return; }
      const ins = await db.from("papers").insert({ subject_id: s.id, year: Number(it.year), variant: v, language, memory_based: memory, has_solutions: solutions, file_path: stored, file_size: it.file.size });
      if (ins.error) { await removePaperFiles(sb, [stored]); patch(it.key, { state: "error", msg: ins.error.code === "23505" ? `Already on the site: ${s.name} · ${it.year} · ${v}` : ins.error.message }); return; }
      ok++; patch(it.key, { state: "done", msg: "Published" });
    };
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, todo.length) }, async () => { while (next < todo.length) await one(todo[next++]); }));
    if (made.size) setSubjects((o) => [...o, ...[...made.values()].filter((m) => !o.some((x) => x.id === m.id))]);
    setRunning(false); setMsg({ ok: ok > 0, t: ok ? `${ok} paper${ok > 1 ? "s" : ""} published. They are live now.` : "Nothing was uploaded. Check the rows below." });
  };
  const ready = queue.filter((x) => x.state === "ready").length;

  return (
    <div className="panel" style={{ display: "grid", gap: 16 }}>
      <div><h3 className="imp-h">1. Where do these papers belong?</h3><p className="hint">Missing a board or course? <button type="button" className="link-btn" onClick={() => goTab("catalog")}>Add it in the Catalog →</button> (new subjects are made from the file names).</p></div>
      <div className="form-grid">
        <div className="field"><label>Category</label><div className="select"><select value={cat} onChange={(e) => { setCat(e.target.value); setBody(""); }}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div></div>
        <div className="field"><label>Find board / exam / university</label><input className="input" value={bodyQ} onChange={(e) => setBodyQ(e.target.value)} placeholder="Type to filter…" /></div>
        <div className="field full"><label>Board / exam / university</label><div className="select"><select value={body} onChange={(e) => setBody(e.target.value)}><option value="">Choose…</option>{bodyOpts.map((x) => <option key={x.id} value={x.id}>{label(x)}</option>)}</select></div></div>
        <div className="field"><label>Class / course</label><div className="select"><select value={program} onChange={(e) => setProgram(e.target.value)} disabled={!body}><option value="">{body ? (programs.length ? "Choose…" : "None yet — add one in the Catalog") : "Pick a board first"}</option>{programs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div></div>
        <div className="field"><label>Session / shift / term</label><input className="input" value={variant} onChange={(e) => setVariant(e.target.value)} placeholder="Main exam, Session 1, June TEE…" /></div>
        <div className="field"><label>Language</label><LangSelect value={language} onChange={setLanguage} /></div>
        <div className="field"><label>Default year</label><div className="select"><select value={defYear} onChange={(e) => setDefYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select></div></div>
        <label className="check"><input type="checkbox" checked={solutions} onChange={(e) => setSolutions(e.target.checked)} /> Includes solutions / answer key</label>
        <label className="check"><input type="checkbox" checked={memory} onChange={(e) => setMemory(e.target.checked)} /> Memory-based (not an official paper)</label>
      </div>
      <div><h3 className="imp-h">2. Add PDFs</h3><p className="hint">If the file name contains the subject and year (e.g. <code>Physics 2023.pdf</code>), they fill in automatically.</p></div>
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
type Row = { id: string; year: number; variant: string; language: string; published: boolean; file_path: string | null; has_content: boolean; body_id: string; body_short: string; program_id: string; program: string; subject_id: string; subject: string; created_at: string };
const MPAGE = 50;
export function Manager() {
  const sb = client; const [rows, setRows] = useState<Row[]>([]); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true); const [msg, setMsg] = useState<M>(null);
  const [q, setQ] = useState(() => new URLSearchParams(location.search).get("q") || ""); const [body, setBody] = useState(""); const [year, setYear] = useState(""); const [live, setLive] = useState(""); const [sort, setSort] = useState("new"); const [page, setPage] = useState(0);
  const [bodies, setBodies] = useState<Body[]>([]); const [open, setOpen] = useState<string | null>(null);
  const years = Array.from({ length: YEARS_BACK + 12 }, (_, i) => CURRENT_YEAR - i);
  useEffect(() => { fetchAll<Body>(sb, "bodies").then((b) => setBodies(b.filter((x) => x.active))); }, [sb]);
  useEffect(() => { setPage(0); }, [q, body, year, live, sort]);
  const load = useCallback(async () => {
    setLoading(true);
    let query = db.from("paper_catalog").select("id,year,variant,language,published,file_path,has_content,body_id,body_short,program_id,program,subject_id,subject,created_at", { count: "exact" });
    for (const tk of q.toLowerCase().split(/\s+/).filter(Boolean)) query = query.ilike("search", `%${tk.replace(/[%,()]/g, "")}%`);
    if (body) query = query.eq("body_id", body); if (year) query = query.eq("year", Number(year)); if (live) query = query.eq("published", live === "live");
    query = sort === "year" ? query.order("year", { ascending: false }).order("subject") : sort === "az" ? query.order("subject").order("year", { ascending: false }) : query.order("created_at", { ascending: false });
    const { data, count, error } = await query.range(page * MPAGE, page * MPAGE + MPAGE - 1);
    if (error) setMsg({ ok: false, t: error.message });
    setRows((data || []) as Row[]); setTotal(count || 0); setLoading(false);
  }, [sb, q, body, year, live, sort, page]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const toggle = async (r: Row) => {
    setRows((x) => x.map((y) => (y.id === r.id ? { ...y, published: !r.published } : y)));
    const { error } = await db.from("papers").update({ published: !r.published }).eq("id", r.id);
    if (error) { setRows((x) => x.map((y) => (y.id === r.id ? { ...y, published: r.published } : y))); setMsg({ ok: false, t: `Couldn’t change ${r.subject} ${r.year}: ${error.message}` }); }
    else setMsg({ ok: true, t: `${r.body_short} · ${r.subject} ${r.year} is now ${r.published ? "hidden from students" : "live"}.` });
  };
  const pages = Math.max(1, Math.ceil(total / MPAGE));
  return (
    <div className="panel" style={{ display: "grid", gap: 12 }}>
      <div className="mgr-filters">
        <label className="search mgr-q"><span className="sr">Search</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: cbse 12 physics 2023" /></label>
        <div className="select"><select aria-label="Board" value={body} onChange={(e) => setBody(e.target.value)}><option value="">All boards</option>{bodies.map((b) => <option key={b.id} value={b.id}>{label(b)}</option>)}</select></div>
        <div className="select"><select aria-label="Year" value={year} onChange={(e) => setYear(e.target.value)}><option value="">All years</option>{years.map((y) => <option key={y}>{y}</option>)}</select></div>
        <div className="select"><select aria-label="Shown" value={live} onChange={(e) => setLive(e.target.value)}><option value="">Live + hidden</option><option value="live">Live only</option><option value="hidden">Hidden only</option></select></div>
        <div className="select"><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest first</option><option value="year">By exam year</option><option value="az">Subject A–Z</option></select></div>
      </div>
      <Msg m={msg} />
      <div className="pager"><span className="hint">{loading ? "Loading…" : total ? `Showing ${page * MPAGE + 1}–${Math.min(total, page * MPAGE + MPAGE)} of ${total.toLocaleString("en-IN")} papers` : "No papers found."}</span>
        {pages > 1 && <span style={{ display: "flex", gap: 6 }}><button className="btn btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>← Previous</button><button className="btn btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next →</button></span>}</div>
      <div className="table-wrap"><table className="table mgr-table"><thead><tr><th>Paper</th><th>Year</th><th>Live</th><th><span className="sr">Actions</span></th></tr></thead><tbody>
        {rows.map((r) => (<Fragment key={r.id}>
          <tr className={open === r.id ? "open" : ""}><td><b>{r.body_short} · {r.subject}</b><br /><span className="hint">{r.program} · {r.variant} · {r.language}{r.has_content ? " · retyped" : ""} · added {fmtDate(r.created_at)}</span></td><td>{r.year}</td>
            <td><button className="toggle" role="switch" aria-checked={r.published} aria-label={r.published ? "Live — tap to hide" : "Hidden — tap to make live"} title={r.published ? "Live — tap to hide" : "Hidden — tap to make live"} onClick={() => toggle(r)} /></td>
            <td style={{ whiteSpace: "nowrap", textAlign: "right" }}><button className="btn btn-sm" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "Close" : "Edit"}</button><a className="btn btn-sm btn-ghost" href={`/paper/${r.id}`} target="_blank" rel="noopener">Open ↗</a></td></tr>
          {open === r.id && <tr className="mgr-edit"><td colSpan={4}><PaperEdit r={r} onDone={(t, gone) => { setMsg({ ok: true, t }); setOpen(null); if (gone) setRows((x) => x.filter((y) => y.id !== r.id)); else load(); }} onError={(t) => setMsg({ ok: false, t })} /></td></tr>}
        </Fragment>))}</tbody></table></div>
      {pages > 1 && <div className="pager"><span className="hint">Page {page + 1} of {pages}</span><span style={{ display: "flex", gap: 6 }}><button className="btn btn-sm" disabled={page === 0} onClick={() => { setPage(page - 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>← Previous</button><button className="btn btn-sm" disabled={page >= pages - 1} onClick={() => { setPage(page + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Next →</button></span></div>}
    </div>
  );
}

// Fix a paper's details in place: subject (within its course), year, session, language. Deleting lives here too,
// away from the everyday buttons.
function PaperEdit({ r, onDone, onError }: { r: Row; onDone: (msg: string, gone?: boolean) => void; onError: (msg: string) => void }) {
  const sb = client; const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subject, setSubject] = useState(r.subject_id); const [year, setYear] = useState(String(r.year)); const [variant, setVariant] = useState(r.variant); const [language, setLanguage] = useState(r.language);
  const [busy, setBusy] = useState(false); const [sure, setSure] = useState(false);
  useEffect(() => { db.from("subjects").select("*").eq("program_id", r.program_id).order("name").then(({ data }) => setSubjects((data || []) as Subject[])); }, [sb, r.program_id]);
  const years = Array.from({ length: YEARS_BACK + 12 }, (_, i) => CURRENT_YEAR - i);
  const changed = subject !== r.subject_id || Number(year) !== r.year || variant.trim() !== r.variant || language !== r.language;
  const save = async () => {
    setBusy(true);
    const { error } = await db.from("papers").update({ subject_id: subject, year: Number(year), variant: variant.trim() || "Main exam", language: language || "English" }).eq("id", r.id);
    setBusy(false);
    if (error) onError(error.code === "23505" ? "Another paper already has exactly these details (same subject, year, session and language). Change one of them, or delete the duplicate." : error.message);
    else onDone(`Saved: ${subjects.find((s) => s.id === subject)?.name || r.subject} ${year}`);
  };
  const remove = async () => {
    setBusy(true);
    if (r.file_path) await removePaperFiles(sb, [r.file_path]);
    const { error } = await db.from("papers").delete().eq("id", r.id); setBusy(false);
    if (error) onError(error.message); else onDone(`Deleted ${r.body_short} · ${r.subject} ${r.year}`, true);
  };
  return (
    <div className="form-grid paper-edit">
      <div className="field"><label>Subject <span className="hint">({r.program})</span></label><div className="select"><select value={subject} onChange={(e) => setSubject(e.target.value)}>{!subjects.some((s) => s.id === subject) && <option value={subject}>{r.subject}</option>}{subjects.map((s) => <option key={s.id} value={s.id}>{s.code ? `${s.code} · ` : ""}{s.name}</option>)}</select></div></div>
      <div className="field"><label>Year</label><div className="select"><select value={year} onChange={(e) => setYear(e.target.value)}>{!years.includes(r.year) && <option>{r.year}</option>}{years.map((y) => <option key={y}>{y}</option>)}</select></div></div>
      <div className="field"><label>Session</label><input className="input" value={variant} onChange={(e) => setVariant(e.target.value)} placeholder="Main exam, Semester 3, Supplementary…" /></div>
      <div className="field"><label>Language</label><LangSelect value={language} onChange={setLanguage} /></div>
      <div className="full pe-act">
        <span style={{ display: "flex", gap: 8 }}><button className="btn btn-primary btn-sm" disabled={!changed || busy} onClick={save}>{busy ? "Saving…" : "Save changes"}</button></span>
        <span className="pe-danger">{sure ? <><span className="hint">Delete for good? This can’t be undone.</span><button className="btn btn-sm btn-danger" disabled={busy} onClick={remove}>Yes, delete</button><button className="btn btn-sm btn-ghost" onClick={() => setSure(false)}>Cancel</button></>
          : <button className="btn btn-sm btn-ghost btn-danger" onClick={() => setSure(true)}>Delete paper…</button>}</span>
      </div>
    </div>
  );
}
