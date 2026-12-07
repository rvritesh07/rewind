"use client";
// The home page's finder, one question at a time: four category tiles, then a list of boards / universities, then
// class or course, semester (where papers are filed by semester) and subject. Each answer folds into a line with
// "Change", and Back beside the question undoes the last one. Subjects are links to the same /papers lists as the finder on the papers page.
import BodyMark from "@/components/BodyMark";
import { useMemo, useRef, useState } from "react";
import Link from "@/components/Link";
import type { Category, Facet } from "@/lib/types";
import { useCatalog } from "@/lib/useCatalog";
import type { Lang } from "@/lib/i18n";
import { bodyLabel, loc } from "@/lib/util";
import { count, isSem, natural, rank, type Opt } from "./SkyFinder";
import { CAT_KEY, ICON } from "@/lib/catIcons";

type Step = "body" | "program" | "session" | "subject";
type Sel = { category?: string; body?: string; program?: string; session?: string };
// one line under each category's name, by kind
const BLURB: Record<string, [string, string]> = {
  school: ["Class 10 and 12 board papers", "क्लास 10 और 12 बोर्ड पेपर"],
  entrance: ["Engineering and science entrances", "इंजीनियरिंग और साइंस प्रवेश परीक्षाएँ"],
  university: ["Semester and term-end papers", "सेमेस्टर और टर्म-एंड पेपर"],
  govt: ["Central and state recruitment", "केंद्र और राज्य भर्ती परीक्षाएँ"],
};
const Icon = ({ d, size = 20 }: { d: string; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const ARROW = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
const years = (rows: Facet[]) => { const y = rows.map((f) => f.year); const a = Math.min(...y), b = Math.max(...y); return a === b ? String(a) : `${a}–${b}`; };

export default function StepPicker({ cats, lang, ex }: { cats: Category[]; lang: Lang; ex: Record<string, string> }) {
  const hi = lang === "hi";
  const facets = useCatalog(null); // fetched after the page shows; the category tiles need only what the server sent
  const [s, setS] = useState<Sel>({});
  const box = useRef<HTMLDivElement>(null);
  const all = useMemo(() => facets || [], [facets]);

  const inCat = all.filter((f) => f.category_id === s.category);
  const inBody = inCat.filter((f) => f.body_id === s.body);
  const inProg = inBody.filter((f) => f.program_id === s.program);
  const inSem = inProg.filter((f) => !s.session || f.variant === s.session);
  const kind = CAT_KEY(s.category || "", cats.find((c) => c.id === s.category)?.name || "");
  const opts: Record<Step, Opt[]> = {
    body: rank(inCat, (f) => f.body_id, (f) => ({ id: f.body_id, t: f.body_short || bodyLabel(lang, f), sub: bodyLabel(lang, f) })),
    program: natural(rank(inBody, (f) => f.program_id, (f) => ({ id: f.program_id, t: loc(lang, f.program, f.program_hi) }))),
    session: natural(rank(inProg.filter((f) => isSem(f.variant)), (f) => f.variant!, (f) => ({ id: f.variant!, t: hi ? f.variant!.replace(/^semester/i, "सेमेस्टर") : f.variant! }))),
    subject: rank(inSem, (f) => f.subject_id, (f) => ({ id: f.subject_id, t: loc(lang, f.subject, f.subject_hi) })),
  };
  const step: Step | null = !s.category ? null : !s.body ? "body" : !s.program ? "program" : opts.session.length && !s.session ? "session" : "subject";

  const pick = (k: keyof Sel, id: string) => {
    const order: (keyof Sel)[] = ["category", "body", "program", "session"];
    const ns: Sel = {}; for (const x of order) { if (x === k) break; ns[x] = s[x]; } ns[k] = id;
    // a step with only one answer is answered for you
    const c = all.filter((f) => f.category_id === ns.category);
    if (!ns.body) { const b = new Set(c.map((f) => f.body_id)); if (b.size === 1) ns.body = [...b][0]; }
    if (ns.body && !ns.program) { const p = new Set(c.filter((f) => f.body_id === ns.body).map((f) => f.program_id)); if (p.size === 1) ns.program = [...p][0]; }
    setS(ns);
    requestAnimationFrame(() => box.current?.querySelector(".pk-step")?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };
  const reset = (k: keyof Sel) => setS((x) => { const order: (keyof Sel)[] = ["category", "body", "program", "session"]; const ns: Sel = {}; for (const y of order) { if (y === k) break; ns[y] = x[y]; } return ns; });
  // Back undoes the last answer the student chose; ones filled in because there was only one option are skipped
  const many: Record<keyof Sel, number> = { category: cats.length, body: opts.body.length, program: opts.program.length, session: opts.session.length };
  const back = () => { const k = (["session", "program", "body", "category"] as (keyof Sel)[]).find((x) => s[x] && many[x] > 1) || "category"; reset(k); };
  const href = (subject: string) => {
    const p = new URLSearchParams({ body: s.body!, program: s.program! }); if (s.session) p.set("session", s.session); p.set("subject", subject); p.set("open1", "1");
    return `/papers?${p}`;
  };

  const L = {
    category: hi ? "श्रेणी" : "Category",
    body: kind === "university" ? (hi ? "यूनिवर्सिटी" : "University") : kind === "school" ? (hi ? "बोर्ड" : "Board") : (hi ? "परीक्षा" : "Exam"),
    program: kind === "school" ? (hi ? "क्लास" : "Class") : (hi ? "कोर्स" : "Course"),
    session: hi ? "सेमेस्टर" : "Semester", subject: hi ? "विषय" : "Subject",
  };
  const ask = (k: Step) => (hi ? `अपना ${L[k].toLowerCase()} चुनें` : `Choose your ${L[k].toLowerCase()}`);
  const name = (k: Step, id?: string) => opts[k].find((o) => o.id === id)?.t || id;
  const done = (k: keyof Sel, label: string, v?: string) => v && (
    <div className="pk-done" key={k}><span><small>{label}</small><b>{v}</b></span><button type="button" className="rw-link" onClick={() => reset(k)}>{hi ? "बदलें" : "Change"}</button></div>);

  if (!s.category) return (
    <div className="picker" ref={box}>
      <div className="pk-cats">
        {cats.map((c) => {
          const k = CAT_KEY(c.id, c.name), soon = !ex[c.id];
          return (
            <button key={c.id} type="button" className="rw-card pk-tile" disabled={soon} onClick={() => pick("category", c.id)}>
              <span className="ic"><Icon d={ICON[k]} size={22} /></span>
              <span className="pk-tt">{loc(lang, c.name, c.name_hi)}</span>
              <span className="pk-tp">{BLURB[k][hi ? 1 : 0]}</span>
              <span className="foot-row"><span>{soon ? (hi ? "जल्द आ रहा है" : "Coming soon") : ex[c.id]}</span>{!soon && ARROW}</span>
            </button>);
        })}
      </div>
    </div>);

  return (
    <div className="picker going" ref={box}>
      {done("category", L.category, loc(lang, cats.find((c) => c.id === s.category)?.name || "", cats.find((c) => c.id === s.category)?.name_hi))}
      {done("body", L.body, name("body", s.body))}
      {opts.program.length > 1 && done("program", L.program, name("program", s.program))}
      {done("session", L.session, name("session", s.session))}
      {step && (
        <div className="pk-step" key={step}>
          <div className="pk-qrow">
            <button type="button" className="pk-back" onClick={back}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6" /></svg>{hi ? "पीछे" : "Back"}</button>
            <h3 className="pk-q">{ask(step)}</h3>
          </div>
          {!facets ? <div className="pk-list" aria-busy="true">{[0, 1, 2, 3].map((i) => <span key={i} className="pk-o pk-wait" />)}</div>
            : !opts[step].length ? <p className="pk-none">{hi ? "अभी यहाँ कोई पेपर नहीं है।" : "No papers here yet."}</p>
            : <div className="pk-list">
              {opts[step].map((o) => {
                const rows = step === "subject" ? inSem.filter((f) => f.subject_id === o.id) : [];
                const subs = step === "program" ? new Set(inBody.filter((f) => f.program_id === o.id).map((f) => f.subject_id)).size : 0;
                const small = step === "body" ? (o.sub !== o.t ? o.sub : undefined) : step === "program" ? (hi ? `${subs} विषय` : `${subs} subject${subs === 1 ? "" : "s"}`) : step === "subject" ? years(rows) : undefined;
                const inner = <>
                  {step === "body" && <span className="ic bm"><BodyMark short={o.t} full={o.sub} size={26} /></span>}
                  <span className="tx"><b>{o.t}</b>{small && <small>{small}</small>}</span>
                  <span className="n">{count(o.n, hi)}</span>
                </>;
                return step === "subject"
                  ? <Link key={o.id} className="pk-o" href={href(o.id)} prefetch={false}>{inner}</Link>
                  : <button key={o.id} type="button" className="pk-o" onClick={() => pick(step, o.id)}>{inner}</button>;
              })}
            </div>}
        </div>)}
    </div>);
}
