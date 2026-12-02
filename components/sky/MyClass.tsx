"use client";
// "Your class" on the home page. Not set yet: one card to pick it (with the class this device opened lately as a
// one-tap suggestion). Set: that class's subjects, newest year first, each one tap from its papers. Change any time.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/Link";
import { useCatalog } from "@/lib/useCatalog";
import { listPaths } from "@/lib/listPath";
import { classLabel, loc } from "@/lib/util";
import { readRecent } from "@/lib/recent";
import { readClass, writeClass, type MyClass as C } from "@/lib/myClass";
import type { Facet } from "@/lib/types";
import type { Lang } from "@/lib/i18n";
import "./myclass.css";

const T = {
  en: { setT: "Set your class once", setS: "Your subjects will be right here every time you open Rewind.", choose: "Choose your class", use: (l: string) => `Use ${l}`, yours: "Your class", change: "Change", find: "Search board, university or class", none: "No class matches that.", all: "All papers", close: "Close", papers: (n: number) => `${n} paper${n === 1 ? "" : "s"}` },
  hi: { setT: "अपनी क्लास एक बार चुनें", setS: "हर बार Rewind खोलते ही आपके विषय यहीं मिलेंगे।", choose: "क्लास चुनें", use: (l: string) => `${l} चुनें`, yours: "आपकी क्लास", change: "बदलें", find: "बोर्ड, यूनिवर्सिटी या क्लास खोजें", none: "ऐसी कोई क्लास नहीं मिली।", all: "सभी पेपर", close: "बंद करें", papers: (n: number) => `${n} पेपर` },
};

export default function MyClass({ lang }: { lang: Lang }) {
  const t = T[lang === "hi" ? "hi" : "en"];
  const [mine, setMine] = useState<C | null | undefined>(undefined); const [picking, setPicking] = useState(false);
  const [hint, setHint] = useState<C | null>(null);
  useEffect(() => {
    const read = () => setMine(readClass()); read(); addEventListener("rw:class", read);
    const r = readRecent().find((x) => x.b && x.g && x.l); if (r) setHint({ b: r.b!, g: r.g!, l: r.l! });
    return () => removeEventListener("rw:class", read);
  }, []);
  const facets = useCatalog(undefined, !!mine || picking) as Facet[] | null;
  if (mine === undefined) return null; // still reading this device: nothing rather than a jump
  if (!mine) return (
    <div className="mc mc-set">
      <div><h3>{t.setT}</h3><p>{t.setS}</p></div>
      <div className="mc-acts">
        {hint && <button type="button" className="mc-btn dark" onClick={() => writeClass(hint)}>{t.use(hint.l)}</button>}
        <button type="button" className={`mc-btn ${hint ? "line" : "dark"}`} onClick={() => setPicking(true)}>{t.choose}</button>
      </div>
      {picking && <Picker t={t} lang={lang} facets={facets} close={() => setPicking(false)} />}
    </div>);
  return (
    <div className="mc">
      <div className="mc-head"><div><span className="mc-eye">{t.yours}</span><h3>{mine.l}</h3></div><button type="button" className="mc-change" onClick={() => setPicking(true)}>{t.change}</button></div>
      <Subjects mine={mine} facets={facets} lang={lang} t={t} />
      {picking && <Picker t={t} lang={lang} facets={facets} close={() => setPicking(false)} />}
    </div>);
}

function Subjects({ mine, facets, lang, t }: { mine: C; facets: Facet[] | null; lang: Lang; t: (typeof T)["en"] }) {
  const { list, all } = useMemo(() => {
    if (!facets) return { list: null, all: "" };
    const paths = listPaths(facets); const m = new Map<string, { id: string; name: string; year: number; n: number }>();
    for (const f of facets) {
      if (f.body_id !== mine.b || f.program_id !== mine.g) continue;
      const s = m.get(f.subject_id);
      if (s) { s.n += f.n; s.year = Math.max(s.year, f.year); } else m.set(f.subject_id, { id: f.subject_id, name: loc(lang, f.subject, f.subject_hi), year: f.year, n: f.n });
    }
    const list = [...m.values()].sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ ...s, href: paths.path({ body: mine.b, program: mine.g, subject: s.id }) || `/papers?body=${mine.b}&program=${mine.g}&subject=${s.id}` }));
    return { list, all: paths.path({ body: mine.b, program: mine.g }) || `/papers?body=${mine.b}&program=${mine.g}` };
  }, [facets, mine, lang]);
  if (!list) return <ul className="mc-grid" aria-hidden="true">{[0, 1, 2, 3].map((i) => <li key={i}><span className="mc-hold" /></li>)}</ul>;
  return (<>
    <ul className="mc-grid">{list.slice(0, 12).map((s) => <li key={s.id}><Link href={s.href} prefetch={false}><b>{s.name}</b><small>{s.year} · {t.papers(s.n)}</small></Link></li>)}</ul>
    <Link className="mc-all" href={all} prefetch={false}>{t.all} →</Link>
  </>);
}

function Picker({ t, lang, facets, close }: { t: (typeof T)["en"]; lang: Lang; facets: Facet[] | null; close: () => void }) {
  const [q, setQ] = useState(""); const box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  const classes = useMemo(() => {
    if (!facets) return [];
    const m = new Map<string, C & { words: string; n: number }>();
    for (const f of facets) {
      const k = `${f.body_id}|${f.program_id}`, c = m.get(k);
      if (c) { c.n += f.n; continue; }
      const l = classLabel(f.body_short || f.body, loc(lang, f.program, f.program_hi));
      m.set(k, { b: f.body_id, g: f.program_id, l, n: f.n, words: `${l} ${f.body} ${f.program} ${f.body_hi || ""} ${f.program_hi || ""}`.toLowerCase() });
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [facets, lang]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = classes.filter((c) => words.every((w) => c.words.includes(w))).slice(0, 40);
  return (
    <div className="mc-wrap" onClick={close}>
      <div className="mc-sheet" role="dialog" aria-modal="true" aria-label={t.choose} onClick={(e) => e.stopPropagation()}>
        <div className="mc-sheet-head"><h3>{t.choose}</h3><button type="button" className="mc-x" aria-label={t.close} onClick={close}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
        <input ref={box} className="mc-find" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.find} aria-label={t.find} />
        {!facets ? <p className="mc-note">…</p> : !shown.length ? <p className="mc-note">{t.none}</p> :
          <ul className="mc-list">{shown.map((c) => <li key={`${c.b}|${c.g}`}><button type="button" onClick={() => { writeClass({ b: c.b, g: c.g, l: c.l }); close(); }}><b>{c.l}</b><small>{t.papers(c.n)}</small></button></li>)}</ul>}
      </div>
    </div>);
}
