"use client";
// Shown on a student's upload when the paper was read well but didn't print where it belongs: they pick the
// university, course, subject and year, and it goes live at once (app/api/upload/place).
import { useEffect, useMemo, useState } from "react";
import { useCatalog } from "@/lib/useCatalog";
import { loc } from "@/lib/util";
import { Ask as Question, popular, useBodies, Years, type Choice } from "./Ask";
import { natural, rank } from "./sky/SkyFinder";

export type Ask = { itemId: string; bodyId: string | null; bodyName: string | null; program: string | null; subject: string | null; year: number | null };
export type Placed = { bodyId: string; programId?: string; programName?: string; subject: string; year: number };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export default function PlaceForm({ ask, onPlace, hi }: { ask: Ask; onPlace: (p: Placed) => Promise<string | null>; hi: boolean }) {
  const t = (en: string, h: string) => (hi ? h : en), { bodies, err, reload } = useBodies();
  const [body, setBody] = useState<Choice | null>(ask.bodyId && ask.bodyName ? { id: ask.bodyId, name: ask.bodyName } : null);
  const [programs, setPrograms] = useState<{ id: string; name: string; short_name: null }[] | null>(null), [program, setProgram] = useState<Choice | null>(null);
  const [subject, setSubject] = useState<Choice | null>(ask.subject ? { name: ask.subject } : null), [year, setYear] = useState(ask.year || 0);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  // the board named on the paper but not matched to ours: matched here if it's the same name
  useEffect(() => { if (!ask.bodyId && ask.bodyName) { const n = norm(ask.bodyName), b = bodies.find((x) => norm(x.name) === n || norm(x.short_name || "") === n); if (b) setBody((x) => x || { id: b.id, name: b.name }); } }, [bodies, ask.bodyId, ask.bodyName]);
  const bodyId = body?.id;
  useEffect(() => {
    setPrograms(null); setProgram(null); if (!bodyId) return; let live = true;
    fetch(`/api/catalog/programs?body=${bodyId}`).then((r) => r.json()).catch(() => ({})).then((d: { programs?: { id: string; name: string }[] }) => {
      if (!live) return; const list = natural((d.programs || []).map((p) => ({ id: p.id, t: p.name }))).map((p) => ({ id: p.id, name: p.t, short_name: null })); setPrograms(list);
      const guess = ask.program && list.find((p) => norm(p.name) === norm(ask.program!)); setProgram(guess || (ask.program && !list.length ? { name: ask.program } : null));
    });
    return () => { live = false; };
  }, [bodyId, ask.program]);
  const facets = useCatalog(null, !!program?.id), lang = hi ? "hi" : "en";
  const subjects = useMemo(() => rank((facets || []).filter((x) => x.program_id === program?.id), (x) => x.subject_id, (x) => ({ id: x.subject_id, t: loc(lang, x.subject, x.subject_hi) })).map((o) => ({ id: o.id, name: o.t, short_name: null })), [facets, program, lang]);
  const ready = !!bodyId && !!program && !!subject && !!year;
  const send = async () => {
    if (!ready || busy) return; setBusy(true); setMsg("");
    // the catalogue's own (English) name for a subject picked in Hindi
    const e = await onPlace({ bodyId: bodyId!, ...(program!.id ? { programId: program!.id } : { programName: program!.name }), subject: facets?.find((x) => x.subject_id === subject!.id)?.subject || subject!.name, year });
    if (e) setMsg(e); setBusy(false);
  };
  const ph = t("Type its name", "नाम लिखें");
  return (
    <div className="up-place">
      <Question label={t("Which university, board or exam?", "कौन-सी यूनिवर्सिटी, बोर्ड या परीक्षा?")} ph={ph} hi={hi} items={bodies} quick={popular(bodies)} err={err} reload={reload} value={body} set={setBody} />
      {programs && <Question label={t("Which class or course?", "कौन-सी क्लास या कोर्स?")} ph={ph} hi={hi} items={programs} quick={programs.slice(0, programs.length > 8 ? 5 : 8)} own value={program} set={setProgram} />}
      {(program || subject) && <Question label={t("Which subject?", "कौन-सा विषय?")} ph={ph} hi={hi} items={subjects} quick={subjects.slice(0, 4)} own value={subject} set={setSubject} />}
      {program && subject && <Years label={t("Which year?", "किस साल का?")} hi={hi} value={year} set={setYear} />}
      {msg && <p className="up-place-err" role="alert">{msg}</p>}
      {ready && <button type="button" className="btn btn-primary" disabled={busy} onClick={send}>{busy ? t("Publishing…", "लाइव हो रहा है…") : program.id ? t("Publish", "लाइव करें") : t("Send", "भेजें")}</button>}
    </div>
  );
}
