"use client";
// Suggestions while typing in a search box, straight from the catalog the finder already loads: "jac 10 maths" →
// "JAC · Class 10 · Mathematics" (and the year if one was typed). Picking one opens that exact list of papers; Enter
// without picking still runs a normal text search.
import { useMemo, useState } from "react";
import { useCatalog } from "@/lib/useCatalog";
import type { Facet } from "@/lib/types";
import type { Lang } from "@/lib/i18n";
import { loc } from "@/lib/util";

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
      m.set(k, { key: k, hay, n: f.n, label: loc(lang, f.subject, f.subject_hi), sub: `${f.body_short || f.body} · ${loc(lang, f.program, f.program_hi)}${year ? ` · ${year}` : ""}`,
        href: `/papers?body=${f.body_id}&program=${f.program_id}&subject=${f.subject_id}${year ? `&year=${year}` : ""}` });
    }
    const hit = (h: string, t: string) => h.includes(` ${t} `) ? 3 : h.includes(` ${t}`) ? 2 : h.includes(t) ? 1 : 0;
    return [...m.values()].map((s) => { let sc = 0; for (const t of terms) { const x = hit(s.hay, t); if (!x) return null; sc += x; } return { ...s, sc }; })
      .filter((x): x is Sug & { hay: string; sc: number } => !!x).sort((a, b) => b.sc - a.sc || b.n - a.n).slice(0, 7);
  }, [facets, q, lang]);
}

/** The dropdown under a search box. Arrow keys move, Enter opens the highlighted one. */
export function SuggestList({ q, lang, open, onPick, active, setActive, list }: { q: string; lang: Lang; open: boolean; onPick: (s: Sug) => void; active: number; setActive: (i: number) => void; list: Sug[] }) {
  if (!open || !q.trim() || !list.length) return null;
  const hi = lang === "hi";
  return (
    <ul className="sugg" role="listbox" aria-label={hi ? "सुझाव" : "Suggestions"}>
      {list.map((s, i) => (
        <li key={s.key} role="option" aria-selected={i === active} className={i === active ? "on" : ""} onMouseDown={(e) => { e.preventDefault(); onPick(s); }} onMouseEnter={() => setActive(i)}>
          <b>{s.label}</b><small>{s.sub} · {hi ? `${s.n} पेपर` : `${s.n} paper${s.n === 1 ? "" : "s"}`}</small>
        </li>))}
    </ul>);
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
