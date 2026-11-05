"use client";
import { useState } from "react";
import Link from "next/link";
import type { Facet } from "@/lib/types";
import { loc, bodyProgram, bodyLabel } from "@/lib/util";
import type { Lang } from "@/lib/i18n";

// Quick download: tabs are the programs with most papers, rows their subjects, columns the latest years. All from the database.
export default function YearMatrix({ facets, lang, max = 5, cols = 8 }: { facets: Facet[]; lang: Lang; max?: number; cols?: number }) {
  const prog = new Map<string, { id: string; label: string; n: number }>();
  for (const f of facets) { const e = prog.get(f.program_id); e ? (e.n += f.n) : prog.set(f.program_id, { id: f.program_id, label: bodyProgram(bodyLabel(lang, f), loc(lang, f.program, f.program_hi), " · "), n: f.n }); }
  const tabs = [...prog.values()].sort((a, b) => b.n - a.n).slice(0, max);
  const [cur, setCur] = useState(tabs[0]?.id || "");
  const [all, setAll] = useState(false);
  if (!tabs.length) return null;
  const rows = new Map<string, { id: string; name: string; years: Set<number> }>();
  for (const f of facets) if (f.program_id === cur) { const r = rows.get(f.subject_id) || { id: f.subject_id, name: loc(lang, f.subject, f.subject_hi), years: new Set<number>() }; r.years.add(f.year); rows.set(f.subject_id, r); }
  const ys = [...new Set(facets.filter((f) => f.program_id === cur).map((f) => f.year))].sort((a, b) => b - a);
  const years = ys.length ? Array.from({ length: Math.min(cols, ys[0] - ys[ys.length - 1] + 1) }, (_, i) => ys[0] - i) : [];
  const list = [...rows.values()].sort((a, b) => b.years.size - a.years.size || a.name.localeCompare(b.name));
  const shown = all ? list : list.slice(0, 8);
  const hi = lang === "hi";
  return (
    <>
      <div className="v3-tabs" role="tablist">{tabs.map((x) => <button key={x.id} type="button" role="tab" aria-selected={x.id === cur} onClick={() => { setCur(x.id); setAll(false); }}>{x.label}</button>)}</div>
      <div className="v3-matrix">
        <div className="v3-mx-scroll"><table>
          <thead><tr><th className="sj">{hi ? "विषय" : "Subject"}</th>{years.map((y, i) => <th key={y} className={i === 0 ? "new" : ""}><span>{y}</span></th>)}</tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.id}><td className="sj">{r.name}</td>{years.map((y) => <td key={y}>{r.years.has(y)
              ? <Link className="cell" href={`/papers?subject=${r.id}&year=${y}`} aria-label={`${r.name} ${y}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14" /></svg></Link>
              : <span className="cell no" aria-label={hi ? "उपलब्ध नहीं" : "Not available yet"}>—</span>}</td>)}</tr>
          ))}</tbody>
        </table></div>
        <div className="v3-mx-foot"><span>{hi ? `${list.length} में से ${shown.length} विषय · — मतलब वह साल अभी नहीं है` : `Showing ${shown.length} of ${list.length} subjects · a dash means we don't have that year yet`}</span>
          {list.length > shown.length && <button type="button" onClick={() => setAll(true)}>{hi ? "सभी विषय दिखाएँ" : `Show all ${list.length} subjects`}</button>}</div>
      </div>
    </>
  );
}
