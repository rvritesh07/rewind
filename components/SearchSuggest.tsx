"use client";
// Suggestions while typing in a search box, straight from the catalog the finder already loads: "jac 10 maths" →
// "JAC · Class 10 · Mathematics" (and the year if one was typed). Picking one opens that exact list of papers; Enter
// without picking still runs a normal text search.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCatalog } from "@/lib/useCatalog";
import type { Facet } from "@/lib/types";
import type { Lang } from "@/lib/i18n";
import { loc } from "@/lib/util";
import uFuzzy from "@leeoniya/ufuzzy";

// One slip of the finger per word is forgiven ("phisics", "chemsitry", "acountancy"): a word that matches nothing is
// looked up among the words the catalog actually uses (uFuzzy, MIT, ~7.5 KB, one error per term), and the closest
// spellings stand in for it. Runs on the phone from the catalog it already has: no database reads.
const uf = new uFuzzy({ intraMode: 1, intraIns: 1, intraSub: 1, intraTrn: 1, intraDel: 1 });
export function spellings(vocab: string[], t: string): string[] {
  if (t.length < 4 || !/^[a-z]+$/.test(t)) return [];
  const idx = uf.filter(vocab, t); if (!idx?.length) return [];
  return idx.map((i) => vocab[i]).filter((w) => Math.abs(w.length - t.length) <= 2).slice(0, 6);
}

type Sug = { key: string; label: string; sub: string; href: string; n: number };
const SYN: Record<string, string> = { maths: "mathematics", math: "mathematics", sci: "science", sst: "social science", eng: "english", hin: "hindi", phy: "physics", chem: "chemistry", bio: "biology", eco: "economics", acc: "accountancy", accounts: "accountancy", cs: "computer science", "10th": "10", "12th": "12", x: "10", xii: "12" };
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9ऀ-ॿ]+/g, " ").trim().split(" ").filter(Boolean).map((w) => SYN[w] || w).join(" ").split(" ");

export function useSuggestions(q: string, lang: Lang): Sug[] {
  const facets = useCatalog() as Facet[] | null;
  return useMemo(() => {
    const ws = words(q); if (!facets || !q.trim() || !ws.length) return [];
    const year = ws.find((w) => /^(19|20)\d\d$/.test(w)); const terms = ws.filter((w) => w !== year);
    if (!terms.length) return [];
    const m = new Map<string, Sug & { hay: string }>();
    for (const f of facets) {
      if (year && String(f.year) !== year) continue;
      const k = `${f.body_id}|${f.program_id}|${f.subject_id}`;
      const cur = m.get(k);
      if (cur) { cur.n += f.n; continue; }
      const hay = ` ${[f.body_short, f.body, f.program, f.subject, f.subject_hi || "", f.program_hi || ""].join(" ").toLowerCase().replace(/[^a-z0-9ऀ-ॿ]+/g, " ")} `;
      m.set(k, { key: k, hay, n: f.n, label: loc(lang, f.subject, f.subject_hi), sub: `${((b, pr) => (pr.toLowerCase() === b.toLowerCase() ? b : `${b} · ${pr}`))(f.body_short || f.body, loc(lang, f.program, f.program_hi))}${year ? ` · ${year}` : ""}`, // "JAM", not "JAM · JAM"
        href: `/papers?body=${f.body_id}&program=${f.program_id}&subject=${f.subject_id}${year ? `&year=${year}` : ""}` });
    }
    // whole word 3, start of a word 2, inside a word 1 — but a short bit like "du" must start a word ("DU", not "eDUcation")
    const hit = (h: string, t: string) => h.includes(` ${t} `) ? 3 : h.includes(` ${t}`) ? 2 : t.length > 2 && h.includes(t) ? 1 : 0;
    const all = [...m.values()];
    // a typed word found nowhere: try the catalog's own spellings that are one slip away (worth less than an exact hit)
    const alts = new Map<string, string[]>();
    for (const t of terms) if (!all.some((x) => hit(x.hay, t))) {
      const vocab = [...new Set(all.flatMap((x) => x.hay.trim().split(" ")))];
      alts.set(t, spellings(vocab, t));
    }
    const score = (h: string, t: string) => { const x = hit(h, t); if (x) return x; for (const a of alts.get(t) || []) if (h.includes(` ${a} `)) return 1; return 0; };
    return all.map((s) => { let sc = 0; for (const t of terms) { const x = score(s.hay, t); if (!x) return null; sc += x; } return { ...s, sc }; })
      .filter((x): x is Sug & { hay: string; sc: number } => !!x).sort((a, b) => b.sc - a.sc || b.n - a.n).slice(0, 7);
  }, [facets, q, lang]);
}

/** The suggestions under a search box: a light, see-through "glass" panel. It is drawn on top of the whole page
 *  (portal, fixed position under the box), so the search card itself stays where it is — tucked behind the grass.
 *  Arrow keys move, Enter opens the highlighted one. */
export function SuggestList({ q, lang, open, onPick, active, setActive, list }: { q: string; lang: Lang; open: boolean; onPick: (s: Sug) => void; active: number; setActive: (i: number) => void; list: Sug[] }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<{ left: number; top: number; width: number; max: number } | null>(null);
  const show = open && !!q.trim() && list.length > 0;
  useLayoutEffect(() => {
    if (!show) { setBox(null); return; }
    let raf = 0;
    const place = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const f = anchor.current?.parentElement; if (!f) return; const r = f.getBoundingClientRect();
      setBox({ left: r.left, top: r.bottom + 8, width: r.width, max: Math.max(160, innerHeight - r.bottom - 20) });
    }); };
    place(); addEventListener("scroll", place, { passive: true, capture: true }); addEventListener("resize", place);
    return () => { cancelAnimationFrame(raf); removeEventListener("scroll", place, { capture: true }); removeEventListener("resize", place); };
  }, [show, list.length]);
  useEffect(() => { if (active >= 0) document.getElementById(`sugg-${active}`)?.scrollIntoView({ block: "nearest" }); }, [active]);
  const hi = lang === "hi";
  return (
    <>
      <span ref={anchor} hidden />
      {show && box && createPortal(
        <ul className="sugg holo" role="listbox" aria-label={hi ? "सुझाव" : "Suggestions"} style={{ left: box.left, top: box.top, width: box.width, maxHeight: box.max }}>
          {list.map((s, i) => (
            <li key={s.key} id={`sugg-${i}`} role="option" aria-selected={i === active} className={i === active ? "on" : ""} onMouseDown={(e) => { e.preventDefault(); onPick(s); }} onMouseEnter={() => setActive(i)}>
              <span className="sg-t"><b>{s.label}</b><small>{s.sub}</small></span>
              <em className="sg-n">{hi ? `${s.n} पेपर` : `${s.n} paper${s.n === 1 ? "" : "s"}`}</em>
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
