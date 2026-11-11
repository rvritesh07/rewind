"use client";
// The four-step finder as dropdown boxes: Category → Board / University → Class / Course → Subject
// (+ Semester only where a course files papers by semester). Same routes as the classic finder.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Category, Facet } from "@/lib/types";
import type { Lang } from "@/lib/i18n";
import { bodyLabel, loc } from "@/lib/util";

type Opt = { id: string; t: string; sub?: string; img?: string; soon?: boolean };
const isSem = (v?: string) => !!v && /^semester\s*\d+/i.test(v);
const SW = ["/sky/sky-day.webp", "/sky/sky-sunset.webp", "/sky/sky-night.webp"];
const CHEV = <span className="chev" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg></span>;
function rank(rows: Facet[], key: (f: Facet) => string, label: (f: Facet) => Opt) {
  const m = new Map<string, { o: Opt; n: number }>();
  for (const f of rows) { const k = key(f); const c = m.get(k); if (c) c.n += f.n; else m.set(k, { o: label(f), n: f.n }); }
  return [...m.values()].sort((a, b) => b.n - a.n || a.o.t.localeCompare(b.o.t, undefined, { numeric: true })).map((x) => x.o);
}

export default function SkyFinder({ facets, cats, lang }: { facets: Facet[]; cats: Category[]; lang: Lang }) {
  const router = useRouter(); const hi = lang === "hi";
  const [v, setV] = useState<string[]>([]); // chosen ids by step
  const [open, setOpen] = useState(0);
  const [filter, setFilter] = useState("");
  const withData = useMemo(() => new Set(facets.map((f) => f.category_id)), [facets]);

  const inCat = facets.filter((f) => f.category_id === v[0]);
  const inBody = inCat.filter((f) => f.body_id === v[1]);
  const inProg = inBody.filter((f) => f.program_id === v[2]);
  const sems = rank(inProg.filter((f) => isSem(f.variant)), (f) => f.variant!, (f) => ({ id: f.variant!, t: hi ? f.variant!.replace(/^semester/i, "सेमेस्टर") : f.variant! }))
    .sort((a, b) => a.t.localeCompare(b.t, undefined, { numeric: true }));
  const hasSem = sems.length > 0;
  const steps: { key: string; label: string; opts: Opt[] }[] = [
    { key: "category", label: hi ? "श्रेणी" : "Category", opts: cats.map((c, i) => ({ id: c.id, t: loc(lang, c.name, c.name_hi), img: SW[i % 3], soon: !withData.has(c.id),
      sub: withData.has(c.id) ? [...new Set(facets.filter((f) => f.category_id === c.id).map((f) => f.body_short))].slice(0, 5).join(" · ") : (hi ? "जल्द आ रहा है" : "Coming soon") })) },
    { key: "body", label: hi ? "बोर्ड / यूनिवर्सिटी" : "Board / University", opts: rank(inCat, (f) => f.body_id, (f) => ({ id: f.body_id, t: f.body_short || bodyLabel(lang, f), sub: bodyLabel(lang, f) })) },
    { key: "program", label: hi ? "क्लास / कोर्स" : "Class / Course", opts: rank(inBody, (f) => f.program_id, (f) => ({ id: f.program_id, t: loc(lang, f.program, f.program_hi) })) },
    ...(hasSem ? [{ key: "session", label: hi ? "सेमेस्टर" : "Semester", opts: sems }] : []),
    { key: "subject", label: hi ? "विषय" : "Subject", opts: rank(inProg.filter((f) => !hasSem || !v[3] || f.variant === v[3]), (f) => f.subject_id, (f) => ({ id: f.subject_id, t: loc(lang, f.subject, f.subject_hi) })) },
  ];
  const label = (k: number) => steps[k].opts.find((o) => o.id === v[k])?.t;

  const choose = (k: number, id: string) => {
    const nv = [...v.slice(0, k), id];
    // skip steps that have only one choice (works off the new selection)
    const auto = (sel: string[]) => {
      const c = facets.filter((f) => f.category_id === sel[0]);
      if (sel.length === 1) { const b = [...new Set(c.map((f) => f.body_id))]; return b.length === 1 ? b[0] : null; }
      const b = c.filter((f) => f.body_id === sel[1]);
      if (sel.length === 2) { const p = [...new Set(b.map((f) => f.program_id))]; return p.length === 1 ? p[0] : null; }
      return null;
    };
    for (let a = auto(nv); a && nv.length < 3; a = auto(nv)) nv.push(a);
    setV(nv); setFilter(""); setOpen(nv.length < steps.length ? nv.length : -1);
  };
  const go = () => {
    const p = new URLSearchParams();
    if (!v[1]) { if (v[0]) p.set("category", v[0]); }
    else { p.set("body", v[1]); if (v[2]) p.set("program", v[2]); steps.forEach((s, i) => { if (i > 2 && v[i]) p.set(s.key, v[i]); }); }
    router.push(`/papers?${p}`);
  };
  if (!facets.length) return null;
  const cur = open >= 0 && open < steps.length ? steps[open] : null;
  const list = cur ? cur.opts.filter((o) => !filter || o.t.toLowerCase().includes(filter.toLowerCase())) : [];
  const pop = cur && (
    <div className="pf-pop" key={`pop${open}`}>
      {cur.opts.length > 8 && <div className="pf-filter"><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={hi ? "खोजें" : `Search ${cur.label.toLowerCase()}`} aria-label={hi ? "खोजें" : `Search ${cur.label.toLowerCase()}`} /></div>}
      <div className={`pf-opts${open === 0 ? " cats4" : ""}`} role="listbox" aria-label={cur.label}>
        {list.map((o, i) => (
          <button key={o.id} type="button" role="option" aria-selected={v[open] === o.id} disabled={o.soon} className={`opt${o.soon ? " soon" : ""}${v[open] === o.id ? " on" : ""}`}
            style={{ animationDelay: `${Math.min(i, 20) * 20}ms` }} onClick={() => choose(open, o.id)}>
            {o.img && <span className="sw" style={{ backgroundImage: `url(${o.img})` }} />}
            <span className="tx"><b>{o.t}</b>{o.sub && o.sub !== o.t && <small>{o.sub}</small>}</span>
          </button>))}
        {!list.length && <p className="pf-none">{hi ? "कुछ नहीं मिला" : "Nothing matches"}</p>}
      </div>
    </div>);
  return (
    <div className={`pf${hasSem ? " f5" : ""}`}>
      <div className="pf-fields">
        {steps.map((s, k) => (
          <div className="pf-cell" key={s.key}>
            <button type="button" className="fld" disabled={k > v.length} aria-haspopup="listbox" aria-expanded={open === k} onClick={() => { setFilter(""); setOpen(open === k ? -1 : k); }}>
              <span className="tx"><small>{s.label}</small><b className={label(k) ? "" : "ph"}>{label(k) || (hi ? "चुनें" : "Choose")}</b></span>{CHEV}
            </button>
            {open === k && <div className="pf-inline">{pop}</div>}
          </div>))}
        <button type="button" className="pf-show" disabled={!v[0]} onClick={go}>{hi ? "पेपर दिखाएँ" : "Show papers"} →</button>
      </div>
      <div className="pf-below">{pop}</div>
    </div>
  );
}
