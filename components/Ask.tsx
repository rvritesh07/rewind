"use client";
// How Rewind asks for a board, course, subject or year: a tap on a usual answer, or a few letters and a tap. Shared by the
// upload form, "where does it belong?" (PlaceForm) and "Request a paper".
import { useEffect, useId, useMemo, useState } from "react";
import { findBody, type Body } from "@/lib/uploadPick";
import "./ask.css";

export type Choice = { id?: string; name: string };
export type Item = Pick<Body, "id" | "name" | "short_name">;
const FIND = <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
const POPULAR = ["CBSE", "JAC", "Bihar Board", "UP Board", "JEE Main"];
/** The busiest boards, after the one used last time. */
export const popular = (bodies: Body[], last?: Choice | null): Choice[] => [...(last ? [last] : []), ...POPULAR.map((s) => bodies.find((b) => b.short_name === s || b.name === s)).filter((b): b is Body => !!b && b.id !== last?.id).map((b) => ({ id: b.id, name: b.short_name || b.name }))].slice(0, 6);

let once: Promise<Body[]> | null = null; // one list for every form on the page
/** Every board, university and exam. `when` false waits; err offers a retry. */
export function useBodies(when = true) {
  const [bodies, setBodies] = useState<Body[]>([]), [err, setErr] = useState(false), [n, setN] = useState(0);
  useEffect(() => {
    if (!when) return; let live = true; setErr(false);
    (once ??= fetch("/api/catalog/bodies").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((d: { bodies: Body[] }) => d.bodies))
      .then((b) => { if (live) setBodies(b); }).catch(() => { once = null; if (live) setErr(true); });
    return () => { live = false; };
  }, [when, n]);
  return { bodies, err, reload: () => setN((x) => x + 1) };
}

/** One question. Unanswered: the usual answers as chips and a box that finds the rest; own = a name that isn't listed is
 *  fine too. Answered: one line with "Change". */
export function Ask({ ref, label, ph, hi, items, quick = [], own = false, value, set, bad = false, err = false, reload, skip }: {
  ref?: React.Ref<HTMLElement>; label: string; ph: string; hi: boolean; items: Item[]; quick?: Choice[]; own?: boolean; value: Choice | null; set: (c: Choice | null) => void; bad?: boolean; err?: boolean; reload?: () => void; skip?: string;
}) {
  const [q, setQ] = useState(""), [at, setAt] = useState(0), id = useId(), typed = q.trim(), low = typed.toLowerCase();
  const hits = useMemo(() => findBody(items, typed, 6), [items, typed]);
  const opts: (Choice & { sub?: string | null })[] = !typed ? [] : [...hits.map((b) => ({ id: b.id, name: b.name, sub: b.short_name === b.name ? null : b.short_name })),
    ...(own && typed.length >= 2 && !hits.some((b) => b.name.toLowerCase() === low || b.short_name?.toLowerCase() === low) ? [{ name: typed }] : [])];
  const choose = (c: Choice) => { set({ id: c.id, name: c.name }); setQ(""); setAt(0); };
  if (value) return <section ref={ref} className="ask-got"><b>{value.name || skip}</b><button type="button" aria-label={`${hi ? "बदलें" : "Change"}: ${label}`} onClick={() => set(null)}>{hi ? "बदलें" : "Change"}</button></section>;
  return (
    <section ref={ref} className={`ask${bad && !typed ? " bad" : ""}`}><h2 id={`${id}h`}>{label}</h2>
      <div className="ask-find">{FIND}<input className="input" role="combobox" aria-expanded={opts.length > 0} aria-controls={`${id}l`} aria-labelledby={`${id}h`} aria-activedescendant={opts.length ? `${id}${at}` : undefined} autoComplete="off" enterKeyHint="done" maxLength={120} value={q} placeholder={ph}
        // the question goes to the top of the screen, so its answers show above a phone's keyboard, not under it
        onFocus={(e) => { const i = e.currentTarget; if (matchMedia("(pointer: coarse)").matches) setTimeout(() => { if (document.activeElement === i) i.closest("section")?.scrollIntoView({ block: "start", behavior: "smooth" }); }, 300); }}
        onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(opts.length - 1, i + 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
          else if (e.key === "Enter") { e.preventDefault(); if (opts[at]) choose(opts[at]); } else if (e.key === "Escape") setQ(""); }} /></div>
      {opts.length > 0 ? <ul className="ask-hits" id={`${id}l`} role="listbox">{opts.map((o, i) => <li key={o.id || "own"} id={`${id}${i}`} role="option" aria-selected={i === at}><button type="button" tabIndex={-1} onClick={() => choose(o)}>{o.id ? <><b>{o.name}</b>{o.sub && <small>{o.sub}</small>}</> : <b>{hi ? `“${o.name}” ही रखें` : `Use “${o.name}”`}</b>}</button></li>)}</ul>
        : typed ? <p className="ask-none" role="status">{hi ? "कुछ नहीं मिला" : "Nothing matches"}</p>
        : err ? <button type="button" className="rw-chip" onClick={reload}>{hi ? "सूची नहीं खुली। फिर से कोशिश करें" : "Couldn't load the list. Try again"}</button>
        : (quick.length > 0 || skip) && <div className="ask-chips">{quick.map((b) => <button key={b.id || b.name} type="button" className="rw-chip" onClick={() => choose(items.find((x) => x.id === b.id) || b)}>{b.name}</button>)}
          {skip && <button type="button" className="rw-chip" onClick={() => choose({ name: "" })}>{skip}</button>}</div>}
    </section>);
}

/** The year, as chips. any: a first chip for "it doesn't matter" (0). */
export function Years({ ref, label, hi, value, set, any, bad = false }: { ref?: React.Ref<HTMLElement>; label: string; hi: boolean; value: number; set: (y: number) => void; any?: string; bad?: boolean }) {
  const id = useId(), now = new Date().getFullYear(), top = any ? [0, now, now - 1, now - 2, now - 3] : [0, 1, 2, 3, 4].map((i) => now - i), old = value && !top.includes(value), older = hi ? "पुराना" : "Older";
  return <section ref={ref} className={`ask${bad ? " bad" : ""}`}><h2 id={id}>{label}</h2><div className="ask-chips" role="group" aria-labelledby={id}>{top.map((y) => <button key={y} type="button" className={`rw-chip${value === y ? " on" : ""}`} aria-pressed={value === y} onClick={() => set(y)}>{y || any}</button>)}
    <span className={`rw-chip ask-old${old ? " on" : ""}`}>{old ? value : older}<select aria-label={older} value={old ? value : ""} onChange={(e) => set(Number(e.target.value))}><option value="" disabled>{older}</option>{Array.from({ length: top[4] - 1990 }, (_, i) => top[4] - 1 - i).map((y) => <option key={y} value={y}>{y}</option>)}</select></span></div></section>;
}
