"use client";
// Shown on a student's upload when the paper was read well but didn't print where it belongs: they pick the
// university, course, subject and year, and it goes live at once (app/api/upload/place).
import { useEffect, useMemo, useState } from "react";

export type Ask = { itemId: string; bodyId: string | null; bodyName: string | null; program: string | null; subject: string | null; year: number | null };
export type Placed = { bodyId: string; programId?: string; programName?: string; subject: string; year: number };
type B = { id: string; name: string; short_name?: string | null };

let bodiesOnce: Promise<B[]> | null = null; // one list for every upload on the page
const loadBodies = () => (bodiesOnce ??= fetch("/api/catalog/bodies").then((r) => r.json()).then((d) => (d.bodies || []) as B[]).catch(() => { bodiesOnce = null; return []; }));
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const YEARS = Array.from({ length: new Date().getFullYear() - 1994 }, (_, i) => new Date().getFullYear() - i);

export default function PlaceForm({ ask, onPlace, hi }: { ask: Ask; onPlace: (p: Placed) => Promise<string | null>; hi: boolean }) {
  const [bodies, setBodies] = useState<B[]>([]);
  const [bodyText, setBodyText] = useState(ask.bodyName || "");
  const [programs, setPrograms] = useState<{ id: string; name: string }[] | null>(null);
  const [programId, setProgramId] = useState(""); const [programName, setProgramName] = useState(ask.program || "");
  const [subject, setSubject] = useState(ask.subject || ""); const [year, setYear] = useState(ask.year ? String(ask.year) : "");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  useEffect(() => { void loadBodies().then(setBodies); }, []);
  const body = useMemo(() => { const t = norm(bodyText); return t ? bodies.find((b) => norm(b.name) === t || (b.short_name && norm(b.short_name) === t)) || null : null; }, [bodyText, bodies]);
  const bodyId = body?.id || (ask.bodyId && bodyText === (ask.bodyName || "") ? ask.bodyId : null);
  useEffect(() => {
    setPrograms(null); setProgramId(""); if (!bodyId) return;
    fetch(`/api/catalog/programs?body=${bodyId}`).then((r) => r.json()).then((d) => {
      const list = (d.programs || []) as { id: string; name: string }[]; setPrograms(list);
      const guess = ask.program && list.find((p) => norm(p.name) === norm(ask.program!)); setProgramId(guess ? guess.id : list.length ? "" : "__other");
    }).catch(() => setPrograms([]));
  }, [bodyId, ask.program]);
  const ready = !!bodyId && !!(programId && (programId !== "__other" || programName.trim())) && subject.trim().length > 1 && !!year;
  const send = async () => {
    if (!ready || busy) return; setBusy(true); setMsg("");
    const e = await onPlace({ bodyId: bodyId!, ...(programId === "__other" ? { programName: programName.trim() } : { programId }), subject: subject.trim(), year: Number(year) });
    if (e) setMsg(e); setBusy(false);
  };
  const t = (en: string, h: string) => (hi ? h : en);
  return (
    <div className="up-place">
      <label className="af"><span>{t("University / board", "यूनिवर्सिटी / बोर्ड")}</span>
        <input list={`pf-b-${ask.itemId}`} value={bodyText} onChange={(e) => setBodyText(e.target.value)} placeholder={t("Start typing…", "लिखना शुरू करें…")} autoComplete="off" />
        <datalist id={`pf-b-${ask.itemId}`}>{bodies.map((b) => <option key={b.id} value={b.name} />)}</datalist></label>
      <label className="af"><span>{t("Course / class", "कोर्स / क्लास")}</span>
        <select value={programId} disabled={!bodyId || programs === null} onChange={(e) => setProgramId(e.target.value)}>
          <option value="">{!bodyId ? t("Pick the university first", "पहले यूनिवर्सिटी चुनें") : programs === null ? t("Loading…", "खुल रहा है…") : t("Choose", "चुनें")}</option>
          {(programs || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          {bodyId && <option value="__other">{t("Not listed", "सूची में नहीं")}</option>}
        </select></label>
      {programId === "__other" && <label className="af"><span>{t("Your course", "आपका कोर्स")}</span><input value={programName} onChange={(e) => setProgramName(e.target.value)} placeholder="e.g. BCA" /></label>}
      <div className="up-place-row">
        <label className="af"><span>{t("Subject", "विषय")}</span><input value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
        <label className="af up-place-year"><span>{t("Year", "साल")}</span>
          <select value={year} onChange={(e) => setYear(e.target.value)}><option value="">—</option>{YEARS.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
      </div>
      {msg && <p className="up-place-err" role="alert">{msg}</p>}
      <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={send}>{busy ? t("Publishing…", "लाइव हो रहा है…") : programId === "__other" ? t("Send", "भेजें") : t("Publish", "लाइव करें")}</button>
    </div>
  );
}
