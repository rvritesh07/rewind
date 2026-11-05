"use client";
import { useState } from "react";
import Link from "next/link";
import type { Facet } from "@/lib/types";
import { loc, bodyProgram, bodyLabel } from "@/lib/util";
import type { Lang } from "@/lib/i18n";

// Tabs = programs with the most papers; rows = their subjects; chips = years that exist. All from the database.
export default function Shelf({ facets, lang, max = 7 }: { facets: Facet[]; lang: Lang; max?: number }) {
  const prog = new Map<string, { id: string; label: string; n: number }>();
  for (const f of facets) {
    const e = prog.get(f.program_id);
    e ? (e.n += f.n) : prog.set(f.program_id, { id: f.program_id, label: bodyProgram(bodyLabel(lang, f), loc(lang, f.program, f.program_hi), " "), n: f.n });
  }
  const tabs = [...prog.values()].sort((a, b) => b.n - a.n).slice(0, max);
  const [cur, setCur] = useState(tabs[0]?.id || "");
  if (!tabs.length) return null;
  const rows = new Map<string, { id: string; name: string; years: number[] }>();
  for (const f of facets) if (f.program_id === cur) {
    const r = rows.get(f.subject_id) || { id: f.subject_id, name: loc(lang, f.subject, f.subject_hi), years: [] };
    r.years.push(f.year); rows.set(f.subject_id, r);
  }
  const top = Math.max(...facets.map((f) => f.year));
  const label = tabs.find((x) => x.id === cur)?.label;
  return (
    <>
      <div className="shelf-tabs" role="tablist">{tabs.map((x) => <button key={x.id} type="button" role="tab" aria-selected={x.id === cur} onClick={() => setCur(x.id)}>{x.label}</button>)}</div>
      <div className="shelf">
        {[...rows.values()].sort((a, b) => a.name.localeCompare(b.name)).map((r) => (
          <div className="srow" key={r.id}>
            <div className="nm"><b>{r.name}</b><span>{label}</span></div>
            <div className="chips">{[...new Set(r.years)].sort((a, b) => b - a).map((y) => (
              <Link key={y} className={`yc${y === top ? " new" : ""}`} href={`/papers?subject=${r.id}&year=${y}`}>{y}</Link>
            ))}</div>
          </div>
        ))}
      </div>
    </>
  );
}
