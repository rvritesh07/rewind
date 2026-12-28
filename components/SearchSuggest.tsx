"use client";
// Suggestions while typing in a search box, straight from the catalog the finder already loads: "jac 10 maths" →
// "JAC · Class 10 · Mathematics" (and the year if one was typed). Picking one opens that exact list of papers; Enter
// without picking runs the full search, which uses the same search (lib/paperSearch), so the two agree.
// Runs on the phone: no database reads, typos forgiven.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCatalog } from "@/lib/useCatalog";
import type { Facet } from "@/lib/types";
import type { Lang } from "@/lib/i18n";
import { loc } from "@/lib/util";
import { find, groups, inYears, makeIndex } from "@/lib/paperSearch";
import { listPaths } from "@/lib/listPath";

type Sug = { key: string; label: string; sub: string; href: string; n: number };

export function useSuggestions(q: string, lang: Lang): Sug[] {
  // fetched and built the first time something is typed, not on every page load (a few thousand entries: ~180 KB and
  // ~0.1 s on a slow phone)
  const typed = useRef(false); if (q.trim()) typed.current = true; // and kept after that
  const facets = useCatalog(undefined, typed.current) as Facet[] | null;
  const paths = useMemo(() => (facets?.length ? listPaths(facets) : null), [facets]);
  const idx = useMemo(() => { if (!facets?.length || !typed.current) return null; return makeIndex(groups(facets)); }, [facets, typed.current]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    if (!idx || !q.trim()) return [];
    // the index has one entry per session; a suggestion is one per board · class · subject
    const m = new Map<string, Sug & { score: number }>();
    const { hits, years } = find(idx, q), year = years && years[0] === years[1] ? years[0] : undefined;
    for (const { g, score } of hits) {
      const k = `${g.body_id}|${g.program_id}|${g.subject_id}`; const cur = m.get(k);
      const n = years ? inYears(g, years) : g.n; if (!n) continue;
      if (cur) { cur.n += n; cur.score = Math.max(cur.score, score); continue; }
      const b = g.body_short || g.body, pr = loc(lang, g.program, g.program_hi);
      m.set(k, { key: k, score, n, label: loc(lang, g.subject, g.subject_hi),
        sub: `${pr.toLowerCase() === b.toLowerCase() ? b : `${b} · ${pr}`}${year ? ` · ${year}` : ""}`, // "JAM", not "JAM · JAM"
        href: (!year && paths?.path({ body: g.body_id, program: g.program_id, subject: g.subject_id })) || `/papers?body=${g.body_id}&program=${g.program_id}&subject=${g.subject_id}${year ? `&year=${year}` : ""}` });
    }
    return [...m.values()].sort((a, b) => b.score - a.score || b.n - a.n).slice(0, 7);
  }, [idx, q, lang, paths]);
}

/** The suggestions under a search box: a light, see-through "glass" panel. It is drawn on top of the whole page
 *  (portal, fixed position under the box), so the search card itself stays where it is — tucked behind the grass.
 *  Arrow keys move, Enter opens the highlighted one. */
export function SuggestList({ q, lang, open, onPick, active, setActive, list }: { q: string; lang: Lang; open: boolean; onPick: (s: Sug) => void; active: number; setActive: (i: number) => void; list: Sug[] }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<{ left: number; width: number; max: number; top?: number; bottom?: number } | null>(null);
  const show = open && !!q.trim() && list.length > 0;
  useLayoutEffect(() => {
    if (!show) { setBox(null); return; }
    let raf = 0;
    const place = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const f = anchor.current?.parentElement; if (!f) return; const r = f.getBoundingClientRect();
      // The phone keyboard covers the bottom of the screen, often leaving no room under the box at all. Measure the
      // room the student can actually see (visualViewport) and, when there isn't enough below, open upwards instead —
      // so the suggestions stay in full view and the keyboard can stay up.
      const vv = window.visualViewport;
      const floor = vv ? vv.offsetTop + vv.height : innerHeight;
      const ceiling = document.querySelector(".header")?.getBoundingClientRect().bottom ?? (vv?.offsetTop ?? 0); // don't run under the header
      const below = floor - r.bottom - 16, above = r.top - ceiling - 16;
      if (below < 220 && above > below) setBox({ left: r.left, width: r.width, bottom: innerHeight - r.top + 8, max: Math.max(160, above) });
      else setBox({ left: r.left, width: r.width, top: r.bottom + 8, max: Math.max(160, below) });
    }); };
    place(); addEventListener("scroll", place, { passive: true, capture: true }); addEventListener("resize", place);
    visualViewport?.addEventListener("resize", place); visualViewport?.addEventListener("scroll", place);
    return () => { cancelAnimationFrame(raf); removeEventListener("scroll", place, { capture: true }); removeEventListener("resize", place);
      visualViewport?.removeEventListener("resize", place); visualViewport?.removeEventListener("scroll", place); };
  }, [show, list.length]);
  useEffect(() => { if (active >= 0) document.getElementById(`sugg-${active}`)?.scrollIntoView({ block: "nearest" }); }, [active]);
  const hi = lang === "hi";
  return (
    <>
      <span ref={anchor} hidden />
      {show && box && createPortal(
        <ul className={`sugg${box.bottom === undefined ? "" : " up"}`} role="listbox" aria-label={hi ? "सुझाव" : "Suggestions"} style={{ left: box.left, top: box.top, bottom: box.bottom, width: box.width, maxHeight: box.max }}>
          {list.map((s, i) => (
            <li key={s.key} id={`sugg-${i}`} role="option" aria-selected={i === active} className={i === active ? "on" : ""} onMouseDown={(e) => { e.preventDefault(); onPick(s); }} onMouseEnter={() => setActive(i)}>
              <b>{s.label}</b>
              <span className="sg-m"><span>{s.sub}</span><em className="sg-n">· {hi ? `${s.n} पेपर` : `${s.n} paper${s.n === 1 ? "" : "s"}`}</em></span>
            </li>))}
          <li className="sg-foot" aria-hidden="true">{hi ? "↑↓ चुनें · Enter खोलें" : "↑↓ to move · Enter to open"}</li>
        </ul>, document.body)}
    </>);
}

/** Keyboard + state glue for a search form: returns props for the input and the list. */
export function useSuggestBox(lang: Lang, go: (href: string) => void) {
  const [q, setQ] = useState(""); const [open, setOpen] = useState(false); const [active, setActive] = useState(-1);
  const list = useSuggestions(q, lang);
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!list.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((active + 1) % list.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active <= 0 ? list.length - 1 : active - 1); }
    else if (e.key === "Enter" && active >= 0 && open) { e.preventDefault(); setOpen(false); go(list[active].href); }
    else if (e.key === "Escape") setOpen(false);
  };
  return { q, setQ: (v: string) => { setQ(v); setOpen(true); setActive(-1); }, open, setOpen, active, setActive, list, onKeyDown };
}
