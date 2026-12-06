"use client";
// The finder as dropdown boxes: Category → Board / University → Class / Course → (Semester where papers are filed by
// semester) → Subject → (Year, on the papers page). Same /papers routes as the classic finder.
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { say } from "../StatusBox";
import type { Category, Facet, Filters } from "@/lib/types";
import { unpackFacets, type PackedFacets } from "@/lib/facetPack";
import { useCatalog } from "@/lib/useCatalog";
import type { Lang } from "@/lib/i18n";
import { bodyLabel, loc } from "@/lib/util";
import "./sky.css";

type Key = "category" | "body" | "program" | "session" | "subject" | "year";
export type Opt = { id: string; t: string; sub?: string; img?: string; ic?: string; mono?: string; soon?: boolean; n?: number };
type Sel = Partial<Record<Key, string>>;
const ORDER: Key[] = ["category", "body", "program", "session", "subject", "year"];
export const isSem = (v?: string) => !!v && /^semester\s*\d+/i.test(v);
const SW = ["/sky/sky-day.webp", "/sky/sky-sunset.webp", "/sky/sky-night.webp"];
// line icons for the four categories (school boards, entrance exams, universities, government jobs)
export const CAT_KEY = (id: string, name: string) => { const x = `${id} ${name}`.toLowerCase(); return /school|board/.test(x) ? "school" : /entr/.test(x) ? "entrance" : /univ/.test(x) ? "university" : /govt|gov|job/.test(x) ? "govt" : "school"; };
export const ICON: Record<string, string> = {   // rounded line icons (Lucide style)
  school: "M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z",
  entrance: "M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20zM12 6a6 6 0 1 0 0 12 6 6 0 1 0 0-12zM12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4z",
  university: "M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0zM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5",
  govt: "M10 18v-7M14 18v-7M18 18v-7M6 18v-7M3 22h18M11.12 2.198a2 2 0 0 1 1.76.006l7.866 3.847c.476.233.31.949-.22.949H3.474c-.53 0-.695-.716-.22-.949z",
};
const CHEV = <span className="chev" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg></span>;
export function rank(rows: Facet[], key: (f: Facet) => string, label: (f: Facet) => Opt) {
  const m = new Map<string, { o: Opt; n: number }>();
  for (const f of rows) { const k = key(f); const c = m.get(k); if (c) c.n += f.n; else m.set(k, { o: label(f), n: f.n }); }
  return [...m.values()].sort((a, b) => b.n - a.n || a.o.t.localeCompare(b.o.t, undefined, { numeric: true })).map((x) => ({ ...x.o, n: x.n }));
}
// "Class 10" before "Class 12", "Semester 2" before "Semester 10": classes and courses read in their natural order
export const natural = (list: Opt[]) => [...list].sort((a, b) => a.t.localeCompare(b.t, undefined, { numeric: true }));
export const count = (n: number | undefined, hi: boolean) => (n ? (hi ? `${n.toLocaleString("en-IN")} पेपर` : `${n.toLocaleString("en-IN")} paper${n === 1 ? "" : "s"}`) : undefined);
const initials = (s: string) => (s.replace(/[^A-Za-z0-9 ]/g, "").length <= 5 && !/\s/.test(s) ? s : s.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && !/^(of|and|the|for)$/i.test(w)).map((w) => w[0]).join("").slice(0, 4)).toUpperCase();

function SkyFinderInner({ facets: packed, cats, lang, initial, withYear = false }: { facets: Facet[] | PackedFacets; cats: Category[]; lang: Lang; initial?: Filters; withYear?: boolean }) {
  const facets = useMemo(() => unpackFacets(packed), [packed]);
  const router = useRouter(); const hi = lang === "hi";
  const [busy, startNav] = useTransition();
  // while the next list loads, the results underneath dim and the button spins (globals.css: html.rw-busy)
  useEffect(() => { document.documentElement.classList.toggle("rw-busy", busy); return () => document.documentElement.classList.remove("rw-busy"); }, [busy]);
  const withData = useMemo(() => new Set(facets.map((f) => f.category_id)), [facets]);
  const [s, setS] = useState<Sel>(() => {
    if (!initial) return {};
    const cat = initial.category || facets.find((f) => f.body_id === initial.body)?.category_id;
    return { category: cat, body: initial.body, program: initial.program, session: initial.session, subject: initial.subject, year: initial.year ? String(initial.year) : undefined };
  });
  // On the papers page the finder is rebuilt after every pick (the URL changed); open the next unanswered box so the
  // flow carries on where the student left off. A finished choice (subject picked) or a search starts closed.
  const [open, setOpen] = useState<Key | null>(() => {
    if (!initial || (!initial.category && !initial.body && !initial.q)) return "category";
    if (initial.subject || (initial.q && !initial.body && !initial.category)) return null;
    if (!initial.body) return "body"; if (!initial.program) return "program"; return "subject";
  });
  const [filter, setFilter] = useState("");
  const [folded, setFolded] = useState(Boolean(initial && initial.subject));   // phones: a one-line summary until tapped

  const inCat = facets.filter((f) => f.category_id === s.category);
  const inBody = inCat.filter((f) => f.body_id === s.body);
  const inProg = inBody.filter((f) => f.program_id === s.program);
  const sems = rank(inProg.filter((f) => isSem(f.variant)), (f) => f.variant!, (f) => ({ id: f.variant!, t: hi ? f.variant!.replace(/^semester/i, "सेमेस्टर") : f.variant! }))
    .sort((a, b) => a.t.localeCompare(b.t, undefined, { numeric: true }));
  const inSem = inProg.filter((f) => !s.session || f.variant === s.session);
  const L: Record<Key, string> = { category: hi ? "श्रेणी" : "Category", body: hi ? "बोर्ड / यूनिवर्सिटी" : "Board / University", program: hi ? "क्लास / कोर्स" : "Class / Course",
    session: hi ? "सेमेस्टर" : "Semester", subject: hi ? "विषय" : "Subject", year: hi ? "साल" : "Year" };
  const opts: Record<Key, Opt[]> = {
    category: cats.map((c, i) => ({ id: c.id, t: loc(lang, c.name, c.name_hi), img: SW[i % 3], ic: ICON[CAT_KEY(c.id, c.name)], soon: !withData.has(c.id), sub: withData.has(c.id) ? undefined : (hi ? "जल्द आ रहा है" : "Coming soon") })),
    body: rank(inCat, (f) => f.body_id, (f) => ({ id: f.body_id, t: f.body_short || bodyLabel(lang, f), sub: bodyLabel(lang, f), mono: initials(f.body_short || f.body) })).map((o) => ({ ...o, sub: [o.sub !== o.t ? o.sub : "", count(o.n, hi)].filter(Boolean).join(" · ") })),
    program: natural(rank(inBody, (f) => f.program_id, (f) => ({ id: f.program_id, t: loc(lang, f.program, f.program_hi) })).map((o) => ({ ...o, sub: count(o.n, hi) }))),
    session: sems,
    subject: rank(inSem, (f) => f.subject_id, (f) => ({ id: f.subject_id, t: loc(lang, f.subject, f.subject_hi) })).map((o) => ({ ...o, sub: count(o.n, hi) })),
    year: [...new Set(inSem.filter((f) => !s.subject || f.subject_id === s.subject).map((f) => f.year))].sort((a, b) => b - a).map((y) => ({ id: String(y), t: String(y) })),
  };
  const steps = ORDER.filter((k) => (k === "session" ? sems.length > 0 : k === "year" ? withYear : true));
  // show a box only once the one before it is answered (session/year are optional and never block)
  const shown = steps.filter((k) => { const i = steps.indexOf(k); return i === 0 || steps.slice(0, i).every((p) => p === "session" || p === "year" || s[p]); });
  const reached = (k: Key) => { const i = steps.indexOf(k); return i === 0 || steps.slice(0, i).every((p) => p === "session" || p === "year" || s[p]); };

  const choose = (k: Key, id: string) => {
    const ns: Sel = {}; for (const key of ORDER) { if (key === k) break; if (s[key]) ns[key] = s[key]; } ns[k] = id;
    // skip a step that has only one choice
    const c = facets.filter((f) => f.category_id === ns.category);
    if (k === "category") { const b = [...new Set(c.map((f) => f.body_id))]; if (b.length === 1) ns.body = b[0]; }
    if (ns.body && !ns.program) { const p = [...new Set(c.filter((f) => f.body_id === ns.body).map((f) => f.program_id))]; if (p.length === 1) ns.program = p[0]; }
    setS(ns); setFilter("");
    const hasSem = !!ns.program && facets.some((f) => f.body_id === ns.body && f.program_id === ns.program && isSem(f.variant));
    const nextSteps = ORDER.filter((x) => (x === "session" ? hasSem : x === "year" ? withYear : true));
    const next = nextSteps.find((x) => ORDER.indexOf(x) > ORDER.indexOf(k) && !ns[x]) || null;
    setOpen(k === "subject" || k === "year" ? null : next);
    // Picking the subject (or a year) is the last real step: open the papers straight away. On the papers page every
    // pick updates the list underneath, so what you see always matches what you've chosen.
    if (k === "subject" || k === "year" || withYear) go(ns, withYear);
  };
  const go = (sel: Sel = s, replace = false) => {
    const p = new URLSearchParams();
    if (!sel.body) { if (sel.category) p.set("category", sel.category); }
    else { p.set("body", sel.body); (["program", "session", "subject", "year"] as Key[]).forEach((k) => { if (sel[k]) p.set(k, sel[k]!); }); }
    say("Finding papers…", "पेपर ढूँढ रहे हैं…", { nav: true });
    if (replace) { startNav(() => router.replace(`/papers?${p}`, { scroll: false })); return; }
    // exactly one paper (the catalog's counts say so): ask for its id and open the paper itself, so the screen goes
    // straight to the paper's loading shape (no list page flashing up and then jumping to the paper)
    const n = facets.filter((f) => (!sel.category || f.category_id === sel.category) && (!sel.body || f.body_id === sel.body) && (!sel.program || f.program_id === sel.program)
      && (!sel.session || f.variant === sel.session) && (!sel.subject || f.subject_id === sel.subject) && (!sel.year || String(f.year) === sel.year)).reduce((a, f) => a + f.n, 0);
    p.set("open1", "1"); // the papers page still opens a lone paper itself (old links, a failed check)
    (n === 1 && sel.subject ? fetch(`/api/papers/one?${p}`).then((r) => r.json() as Promise<{ id?: string }>).catch(() => ({} as { id?: string })) : Promise.resolve({} as { id?: string }))
      .then(({ id }) => startNav(() => router.push(id ? `/paper/${id}` : `/papers?${p}`)));
  };
  if (!facets.length) return null;
  const list = open ? opts[open].filter((o) => !filter || o.t.toLowerCase().includes(filter.toLowerCase())) : [];
  const pop = open && (
    <div className="pf-pop" key={`pop-${open}`}>
      {opts[open].length > 8 && <div className="pf-filter"><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={hi ? "खोजें" : `Search ${L[open].toLowerCase()}`} aria-label={hi ? "खोजें" : `Search ${L[open].toLowerCase()}`} /></div>}
      <div className={`pf-opts${open === "category" ? " cats4" : ""}`} role="listbox" aria-label={L[open]}>
        {list.map((o, i) => (
          <button key={o.id} type="button" role="option" aria-selected={s[open] === o.id} disabled={o.soon} className={`opt${o.soon ? " soon" : ""}${s[open] === o.id ? " on" : ""}`}
            style={{ animationDelay: `${Math.min(i, 20) * 20}ms` }} onClick={() => choose(open, o.id)}>
            {!o.img && o.mono && <span className="mono" aria-hidden="true">{o.mono}</span>}
            {o.img && <span className="sw" style={{ ["--sw" as string]: `url(${o.img})`, ["--sw2" as string]: `image-set(url(${o.img.replace(/\.webp$/, ".avif")}) type("image/avif"),url(${o.img}) type("image/webp"))` }}>{o.ic && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={o.ic} /></svg>}</span>}
            <span className="tx"><b>{o.t}</b>{o.sub && o.sub !== o.t && <small>{o.sub}</small>}</span>
          </button>))}
        {!list.length && <p className="pf-none">{hi ? "कुछ नहीं मिला" : "Nothing matches"}</p>}
      </div>
    </div>);
  const label = (k: Key) => opts[k].find((o) => o.id === s[k])?.t;
  return (
    <div className={`pf${folded ? " folded" : ""}`} style={{ ["--pf-n" as string]: shown.length }}>
      {folded && <button type="button" className="pf-sum" onClick={() => setFolded(false)}>
        <span className="tx"><small>{hi ? "फ़िल्टर" : "Filters"}</small><b>{steps.map((k) => label(k)).filter(Boolean).join(" · ") || (hi ? "चुनें" : "Choose")}</b></span>
        <span className="pf-edit">{hi ? "बदलें" : "Change"}</span></button>}
      <div className="pf-fields">
        {shown.map((k) => (
          <div className="pf-cell" key={k}>
            <button type="button" className="fld" disabled={!reached(k)} aria-haspopup="listbox" aria-expanded={open === k} onClick={() => { setFilter(""); setOpen(open === k ? null : k); }}>
              <span className="tx"><small>{L[k]}</small><b className={label(k) ? "" : "ph"}>{label(k) || (k === "year" ? (hi ? "सभी साल" : "All years") : hi ? "चुनें" : "Choose")}</b></span>{CHEV}
            </button>
            {open === k && <div className="pf-inline">{pop}</div>}
          </div>))}
        {s.category && !withYear && <button type="button" className={`pf-show${busy ? " busy" : ""}`} onClick={() => go()} disabled={busy} aria-busy={busy}>
          {busy ? <><span className="pf-spin" aria-hidden="true" />{hi ? "खुल रहा है…" : "Opening…"}</> : <>{hi ? "पेपर दिखाएँ" : "Show papers"} →</>}</button>}
      </div>
      <div className="pf-below">{pop}</div>
    </div>
  );
}

// The finder waits for the catalog (fetched after the page shows, unless the server handed it in) and then starts,
// so its first state is worked out from the real data. Until then a same-size placeholder keeps the layout still.
export default function SkyFinder(props: { facets?: Facet[] | PackedFacets | null; cats: Category[]; lang: Lang; initial?: Filters; withYear?: boolean }) {
  const facets = useCatalog(props.facets);
  if (!facets) { // the same shape as the finder will have, so nothing jumps when it arrives
    const f = props.initial || {}; const picked = [f.category || f.body, f.body, f.program, f.session, f.subject].filter(Boolean).length;
    const done = !!f.subject || (!!f.q && !f.body && !f.category);
    return (
      <div className={`pf pf-wait${done ? " done" : ""}`} role="status" aria-busy="true" aria-label="Loading">
        <div className="pf-sk-fields">{Array.from({ length: Math.min(5, done ? picked : picked + 1) || 1 }, (_, i) => <div key={i} className="pf-sk fld" />)}</div>
        {!done && <div className="pf-sk-rows"><i /><i /><i /><i /></div>}
      </div>);
  }
  // no catalog (offline, or it didn't load): one calm line in the finder's place; it fills in by itself once back online
  if (!facets.length) return <div className="pf pf-off" role="status">{props.lang === "hi" ? "आप ऑफ़लाइन हैं। पेपर चुनने के लिए इंटरनेट से जुड़ें।" : "You're offline. Connect to pick your paper."}</div>;
  return <SkyFinderInner {...props} facets={facets} />;
}
