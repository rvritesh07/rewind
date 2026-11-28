"use client";
import { db } from "@/lib/db/client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { KINDS, LEVELS, Msg, fetchAll, label, nul, type Body, type Cat, type Program, type Subject } from "./shared";

// Three linked columns: Boards/Universities/Exams → Classes/Courses → Subjects. Everything is a database row.
export default function Catalog() {
  const sb = supabase()!;
  const [cats, setCats] = useState<Cat[]>([]);
  const [bodies, setBodies] = useState<Body[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [cat, setCat] = useState(""); const [q, setQ] = useState("");
  const [bodyId, setBodyId] = useState(""); const [progId, setProgId] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, b] = await Promise.all([fetchAll<Cat>(sb, "categories", "*", "sort"), fetchAll<Body>(sb, "bodies")]);
      setCats(c); setBodies(b); if (!cat && c[0]) setCat(c[0].id);
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
  }, [sb, cat]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!bodyId) { setPrograms([]); return; } db.from("programs").select("*").eq("body_id", bodyId).order("sort").order("name").then(({ data }) => setPrograms((data || []) as Program[])); setProgId(""); }, [sb, bodyId]);
  useEffect(() => { if (!progId) { setSubjects([]); return; } db.from("subjects").select("*").eq("program_id", progId).order("sort").order("name").then(({ data }) => setSubjects((data || []) as Subject[])); }, [sb, progId]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return bodies.filter((b) => b.category_id === cat && (!s || `${b.name} ${b.short_name || ""} ${b.state || ""}`.toLowerCase().includes(s))).slice(0, 300);
  }, [bodies, cat, q]);
  const body = bodies.find((b) => b.id === bodyId);

  const run = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    const { error } = await p; setMsg(error ? { ok: false, t: error.message } : { ok: true, t: ok }); return !error;
  };
  const addBody = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const name = String(f.get("name") || "").trim(); if (!name || !cat) return;
    if (await run(db.from("bodies").insert({ category_id: cat, name, short_name: nul(String(f.get("short") || "")), kind: String(f.get("kind") || "board"), source: "admin" }), `Added ${name}`)) { (e.target as HTMLFormElement).reset(); load(); }
  };
  const addProgram = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const name = String(f.get("name") || "").trim(); if (!name || !bodyId) return;
    if (await run(db.from("programs").insert({ body_id: bodyId, name, level: nul(String(f.get("level") || "")) }), `Added ${name}`)) { (e.target as HTMLFormElement).reset(); const { data } = await db.from("programs").select("*").eq("body_id", bodyId).order("sort").order("name"); setPrograms((data || []) as Program[]); }
  };
  const addSubject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const names = String(f.get("name") || "").split(/\n|;/).map((s) => s.trim()).filter(Boolean); if (!names.length || !progId) return;
    if (await run(db.from("subjects").upsert(names.map((name) => ({ program_id: progId, name })), { onConflict: "program_id,name", ignoreDuplicates: true }), `Added ${names.length} subject${names.length > 1 ? "s" : ""}`)) { (e.target as HTMLFormElement).reset(); const { data } = await db.from("subjects").select("*").eq("program_id", progId).order("sort").order("name"); setSubjects((data || []) as Subject[]); }
  };
  const toggle = async (table: string, id: string, active: boolean, after: () => void) => { if (await run(db.from(table).update({ active: !active }).eq("id", id), active ? "Hidden from the site" : "Visible on the site")) after(); };
  const remove = async (table: string, id: string, after: () => void) => {
    setConfirm(null);
    if (await run(db.from(table).delete().eq("id", id), "Deleted")) after();
  };
  const saveBody = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (!body) return; const f = new FormData(e.currentTarget);
    const patch = { name: String(f.get("name")).trim(), short_name: nul(String(f.get("short_name"))), name_hi: nul(String(f.get("name_hi"))), kind: String(f.get("kind")),
      conducted_by: nul(String(f.get("conducted_by"))), state: nul(String(f.get("state"))), website: nul(String(f.get("website"))), category_id: String(f.get("category_id")) };
    if (await run(db.from("bodies").update(patch).eq("id", body.id), "Saved")) load();
  };
  const rename = async (table: "programs" | "subjects", row: Program | Subject, e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const patch: Record<string, unknown> = { name: String(f.get("name")).trim(), name_hi: nul(String(f.get("name_hi"))) };
    if (table === "subjects") patch.code = nul(String(f.get("code"))); else patch.level = nul(String(f.get("level")));
    if (await run(db.from(table).update(patch).eq("id", row.id), "Saved")) {
      if (table === "programs") setPrograms((ps) => ps.map((p) => (p.id === row.id ? { ...p, ...patch } as Program : p)));
      else setSubjects((ss) => ss.map((s) => (s.id === row.id ? { ...s, ...patch } as Subject : s)));
    }
  };
  const prog = programs.find((p) => p.id === progId);
  const Del = ({ table, id, after }: { table: string; id: string; after: () => void }) => confirm === id
    ? <><button className="btn btn-sm btn-danger" type="button" onClick={() => remove(table, id, after)}>Yes, delete</button><button className="btn btn-sm btn-ghost" type="button" onClick={() => setConfirm(null)}>Cancel</button></>
    : <button className="btn btn-sm btn-ghost" type="button" onClick={() => setConfirm(id)}>Delete</button>;

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <Msg m={msg} />
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <div className="select" style={{ minWidth: 200 }}><select value={cat} onChange={(e) => { setCat(e.target.value); setBodyId(""); }} aria-label="Category">{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <label className="search" style={{ flex: 1, minWidth: 200 }}><span className="sr">Filter</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${bodies.filter((b) => b.category_id === cat).length} in ${cats.find((c) => c.id === cat)?.name || "this category"}…`} /></label>
      </div>
      {!cats.length && <p className="hint">Add a category first (Categories tab), e.g. “School Boards”.</p>}
      <div className="tree">
        <div className="col"><h3>Boards / universities / exams</h3>
          <div className="list">{shown.map((b) => (
            <button type="button" key={b.id} className={`item${b.active ? "" : " off"}`} aria-selected={b.id === bodyId} onClick={() => setBodyId(b.id)}><span className="grow">{b.short_name ? <><b>{b.short_name}</b><small className="full">{b.name}</small></> : b.name}</span><small>{b.kind}</small></button>
          ))}{!shown.length && <p className="hint col-empty">{q ? "Nothing matches." : "None yet — add one below."}</p>}</div>
          <form onSubmit={addBody} className="col-add"><b>Add to {cats.find((c) => c.id === cat)?.name || "this category"}</b>
            <input className="input" name="name" placeholder="Full name, e.g. Jharkhand Academic Council" aria-label="Full name" required />
            <div className="col-add-row"><input className="input" name="short" placeholder="Short name, e.g. JAC" aria-label="Short name" />
              <div className="select"><select name="kind" defaultValue={cat === "universities" ? "university" : cat === "govt-jobs" ? "recruiter" : cat === "entrance" ? "exam" : "board"} aria-label="Type">{KINDS.map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></div></div>
            <button className="btn btn-sm btn-primary">Add</button></form>
        </div>
        <div className="col"><h3>{body ? `Classes / courses in ${body.short_name || body.name}` : "Classes / courses"}</h3>
          <div className="list">{programs.map((p) => (
            <button type="button" key={p.id} className={`item${p.active ? "" : " off"}`} aria-selected={p.id === progId} onClick={() => setProgId(p.id)}><span className="grow">{p.name}</span><small>{p.level || ""}</small></button>
          ))}{!body ? <p className="hint col-empty">← Pick a board, university or exam to see its classes and courses.</p> : !programs.length && <p className="hint col-empty">No classes or courses yet — add one below.</p>}</div>
          {body && <form onSubmit={addProgram} className="col-add"><b>Add a class / course</b><input className="input" name="name" placeholder="e.g. Class 12, BCA, Prelims" required />
            <div className="col-add-row"><div className="select"><select name="level" defaultValue="" aria-label="Level">{["", ...LEVELS].map((k) => <option key={k} value={k}>{k ? k.toUpperCase() : "Level (optional)"}</option>)}</select></div><button className="btn btn-sm btn-primary">Add</button></div></form>}
        </div>
        <div className="col"><h3>{prog ? `Subjects in ${prog.name}` : "Subjects"}</h3>
          <div className="list">{subjects.map((s) => (
            <div key={s.id} className={`item${s.active ? "" : " off"}`}><span className="grow">{s.code ? `${s.code} · ` : ""}{s.name}</span>
              <button className="btn btn-sm btn-ghost" type="button" onClick={() => toggle("subjects", s.id, s.active, () => setSubjects((x) => x.map((y) => (y.id === s.id ? { ...y, active: !y.active } : y))))}>{s.active ? "Hide" : "Show"}</button>
              <Del table="subjects" id={s.id} after={() => setSubjects((x) => x.filter((y) => y.id !== s.id))} /></div>
          ))}{!prog ? <p className="hint col-empty">← Pick a class or course to see its subjects.</p> : !subjects.length && <p className="hint col-empty">No subjects yet — add some below.</p>}</div>
          {prog && <form onSubmit={addSubject} className="col-add"><b>Add subjects</b><textarea className="input" name="name" rows={2} placeholder="One per line, or separated by ; e.g. Physics; Chemistry; Mathematics" style={{ resize: "vertical" }} /><button className="btn btn-sm btn-primary">Add</button></form>}
        </div>
      </div>

      {body && (
        <form className="panel form-grid" onSubmit={saveBody} key={body.id}>
          <div className="full" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ fontSize: "1.2rem", margin: 0 }}>{body.name}</h2>
            <span style={{ display: "flex", gap: 6 }}><button type="button" className="btn btn-sm" onClick={() => toggle("bodies", body.id, body.active, load)}>{body.active ? "Hide from site" : "Show on site"}</button><Del table="bodies" id={body.id} after={() => { setBodyId(""); load(); }} /></span>
          </div>
          <div className="field"><label>Full name</label><input className="input" name="name" defaultValue={body.name} required /></div>
          <div className="field"><label>Short name</label><input className="input" name="short_name" defaultValue={body.short_name || ""} /></div>
          <div className="field"><label>Hindi name</label><input className="input" name="name_hi" defaultValue={body.name_hi || ""} /></div>
          <div className="field"><label>Conducted by</label><input className="input" name="conducted_by" defaultValue={body.conducted_by || ""} placeholder="e.g. NTA" /></div>
          <div className="field"><label>Type</label><div className="select"><select name="kind" defaultValue={body.kind}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></div></div>
          <div className="field"><label>Category</label><div className="select"><select name="category_id" defaultValue={body.category_id}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div></div>
          <div className="field"><label>State</label><input className="input" name="state" defaultValue={body.state || ""} /></div>
          <div className="field"><label>Website</label><input className="input" name="website" defaultValue={body.website || ""} /></div>
          {body.aishe_code && <p className="hint full">AISHE code {body.aishe_code} · {body.university_type || ""} · source: {body.source}</p>}
          <div className="full"><button className="btn btn-primary">Save details</button></div>
        </form>
      )}
      {prog && (
        <form className="panel form-grid" onSubmit={(e) => rename("programs", prog, e)} key={prog.id}>
          <div className="full" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ fontSize: "1.1rem", margin: 0 }}>{prog.name}</h2>
            <span style={{ display: "flex", gap: 6 }}><button type="button" className="btn btn-sm" onClick={() => toggle("programs", prog.id, prog.active, () => setPrograms((x) => x.map((y) => (y.id === prog.id ? { ...y, active: !y.active } : y))))}>{prog.active ? "Hide" : "Show"}</button><Del table="programs" id={prog.id} after={() => { setProgId(""); setPrograms((x) => x.filter((y) => y.id !== prog.id)); }} /></span>
          </div>
          <div className="field"><label>Name</label><input className="input" name="name" defaultValue={prog.name} required /></div>
          <div className="field"><label>Hindi name</label><input className="input" name="name_hi" defaultValue={prog.name_hi || ""} /></div>
          <div className="field"><label>Level</label><div className="select"><select name="level" defaultValue={prog.level || ""}>{["", ...LEVELS].map((k) => <option key={k} value={k}>{k || "—"}</option>)}</select></div></div>
          <div className="full"><button className="btn btn-primary">Save</button></div>
        </form>
      )}
    </div>
  );
}
