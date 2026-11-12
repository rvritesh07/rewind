"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Category, Facet, Filters } from "@/lib/types";
import { unpackFacets, type PackedFacets } from "@/lib/facetPack";
import { useCatalog } from "@/lib/useCatalog";
import { DICT, type Lang } from "@/lib/i18n";
import { bodyLabel, loc } from "@/lib/util";

type Opt = { id: string; label: string };
const uniqBy = (rows: Opt[]) => [...new Map(rows.map((r) => [r.id, r])).values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
const isSem = (v?: string) => !!v && /^semester\s*\d+/i.test(v);

const CAT_KEY = (id: string) => (/school|board/.test(id) ? "school" : /entr/.test(id) ? "entrance" : /univ/.test(id) ? "university" : /govt|job/.test(id) ? "govt" : "school");
const ic = (d: string) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const CAT_ICON: Record<string, JSX.Element> = {
  school: ic("M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5M8 7h8M8 11h6"),
  entrance: ic("M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01"),
  university: ic("M2 9l10-5 10 5-10 5zM6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5M22 9v6"),
  govt: ic("M3 21h18M4 10h16M12 3l9 5H3zM6 10v8M10 10v8M14 10v8M18 10v8"),
};

function Sel({ id, label, value, ph, opts, onChange, disabled }: { id: string; label: string; value: string; ph: string; opts: Opt[]; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div className="field"><label htmlFor={id}>{label}</label>
      <div className="sel"><select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="">{ph}</option>{opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select></div></div>
  );
}

function FinderInner({ facets: packed, cats, lang, initial = {} }: { facets: Facet[] | PackedFacets; cats: Category[]; lang: Lang; initial?: Filters }) {
  const facets = useMemo(() => unpackFacets(packed), [packed]);
  const t = DICT[lang]; const router = useRouter();
  const withData = useMemo(() => new Set(facets.map((f) => f.category_id)), [facets]);
  const catN = useMemo(() => { const m = new Map<string, number>(); for (const f of facets) m.set(f.category_id, (m.get(f.category_id) || 0) + f.n); return m; }, [facets]);
  const start = initial.category || facets.find((f) => f.body_id === initial.body)?.category_id || cats.find((c) => withData.has(c.id))?.id || cats[0]?.id || "";
  const [cat, setCat] = useState(start);
  const [body, setBody] = useState(initial.body || "");
  const [program, setProgram] = useState(initial.program || "");
  const [session, setSession] = useState(initial.session || "");
  const [subject, setSubject] = useState(initial.subject || "");
  const [year, setYear] = useState(initial.year ? String(initial.year) : "");

  const inCat = facets.filter((f) => f.category_id === cat);
  const bodies = uniqBy(inCat.map((f) => ({ id: f.body_id, label: bodyLabel(lang, f) })));
  const inBody = inCat.filter((f) => f.body_id === body);
  const programs = uniqBy(inBody.map((f) => ({ id: f.program_id, label: loc(lang, f.program, f.program_hi) })));
  const inProg0 = inBody.filter((f) => !program || f.program_id === program);
  // Semester only where papers are filed by semester (universities); boards and exams don't get the extra step.
  const sessions = uniqBy(inProg0.filter((f) => isSem(f.variant)).map((f) => ({ id: f.variant!, label: f.variant!.replace(/^semester/i, lang === "hi" ? "सेमेस्टर" : "Semester") })));
  const inProg = inProg0.filter((f) => !session || f.variant === session);
  const subjects = uniqBy(inProg.map((f) => ({ id: f.subject_id, label: loc(lang, f.subject, f.subject_hi) })));
  const years = [...new Set(inProg.filter((f) => !subject || f.subject_id === subject).map((f) => f.year))].sort((a, b) => b - a).map((y) => ({ id: String(y), label: String(y) }));

  const pickBody = (v: string) => {
    setBody(v); setYear(""); setSession("");
    const ps = [...new Set(inCat.filter((f) => f.body_id === v).map((f) => f.program_id))];
    const p = ps.length === 1 ? ps[0] : ""; setProgram(p);
    const ss = [...new Set(inCat.filter((f) => f.body_id === v && (!p || f.program_id === p)).map((f) => f.subject_id))];
    setSubject(ss.length === 1 ? ss[0] : "");
  };
  const pickProgram = (v: string) => {
    setProgram(v); setYear(""); setSession("");
    const ss = [...new Set(inBody.filter((f) => !v || f.program_id === v).map((f) => f.subject_id))];
    setSubject(ss.length === 1 ? ss[0] : "");
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); const p = new URLSearchParams();
    if (!body) { if (cat) p.set("category", cat); }
    else { p.set("body", body); if (program) p.set("program", program); if (session) p.set("session", session); if (subject) p.set("subject", subject); if (year) p.set("year", year); }
    router.push(`/papers?${p}`);
  };

  if (!facets.length) return <div className="finder"><p className="hint" style={{ margin: 0 }}>{t.emptySub}</p></div>;
  return (
    <div className="finder">
      <div className="ccards" role="tablist" aria-label={t.category}>
        {cats.map((c) => { const n = catN.get(c.id) || 0; return (
          <button key={c.id} type="button" role="tab" className={`cc cc-${CAT_KEY(c.id)}`} aria-selected={cat === c.id} disabled={!n}
            onClick={() => { setCat(c.id); setBody(""); setProgram(""); setSession(""); setSubject(""); setYear(""); }}>
            <span className="cc-ic" aria-hidden="true">{CAT_ICON[CAT_KEY(c.id)]}</span>
            <span className="cc-t"><b>{loc(lang, c.name, c.name_hi)}</b><small>{n ? `${n} ${t.papers}` : lang === "hi" ? "जल्द आ रहा है" : "Coming soon"}</small></span>
          </button>); })}
      </div>
      <form className={`fields${sessions.length ? " f5" : ""}`} onSubmit={submit}>
        <Sel id="f-body" label={t.exam} value={body} ph={t.choose} opts={bodies} onChange={pickBody} disabled={!bodies.length} />
        <Sel id="f-program" label={t.level} value={program} ph={body ? t.any : "—"} opts={programs} onChange={pickProgram} disabled={!body} />
        {sessions.length > 0 && <Sel id="f-session" label={t.semester} value={session} ph={t.any} opts={sessions} onChange={(v) => { setSession(v); setSubject(""); setYear(""); }} />}
        <Sel id="f-subject" label={t.subject} value={subject} ph={body ? t.any : "—"} opts={subjects} onChange={(v) => { setSubject(v); setYear(""); }} disabled={!body} />
        <Sel id="f-year" label={t.year} value={year} ph={body ? t.allYears : "—"} opts={years} onChange={setYear} disabled={!body} />
        <button className="go" type="submit">{t.go} →</button>
      </form>
    </div>
  );
}

// The finder waits for the catalog (fetched after the page shows, unless the server handed it in) and then starts,
// so its first state is worked out from the real data. Until then a same-size placeholder keeps the layout still.
export default function Finder(props: { facets?: Facet[] | PackedFacets | null; cats: Category[]; lang: Lang; initial?: Filters }) {
  const facets = useCatalog(props.facets);
  if (!facets) return <div className="finder" aria-busy="true" style={{ minHeight: 220 }} />;
  return <FinderInner {...props} facets={facets} />;
}
