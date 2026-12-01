"use client";
// Quick links under the home search: the classes this student opened lately (kept on this device) first, then the
// classes most students open. Three in all; the server's list shows until the device's own is read.
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { readRecent } from "@/lib/recent";

type Chip = { key: string; href: string; label: string; mine?: boolean };
const CLOCK = <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;

// the chips last shown in this tab: Home's loading screen shows them again, so coming back to Home doesn't flash
let shown: { chips: Chip[]; label: string } | null = null;
export function ChipsAgain({ children }: { children: React.ReactNode }) {
  const [last] = useState(() => shown); // read once (the server has none, so its loading screen keeps the outline)
  if (!last) return <>{children}</>;
  return <nav className="sky-quick" aria-label={last.label}>{last.chips.map((c) => <Link key={c.key} href={c.href} className={c.mine ? "mine" : undefined}>{c.mine && CLOCK}<span>{c.label}</span></Link>)}</nav>;
}

export default function QuickChips({ popular, label }: { popular: Chip[]; label: string }) {
  const [chips, setChips] = useState(() => shown?.label === label ? shown.chips : popular.slice(0, 3));
  useEffect(() => { shown = { chips, label }; }, [chips, label]);
  useEffect(() => {
    const mine: Chip[] = [];
    for (const r of readRecent()) {
      if (!r.b || !r.g || !r.l || mine.some((c) => c.key === `${r.b}|${r.g}`)) continue;
      mine.push({ key: `${r.b}|${r.g}`, href: `/papers?body=${r.b}&program=${r.g}`, label: r.l, mine: true });
      if (mine.length === 2) break;
    }
    if (mine.length) setChips([...mine, ...popular.filter((p) => !mine.some((m) => m.key === p.key))].slice(0, 3));
  }, [popular]);
  return (
    <nav className="sky-quick" aria-label={label}>
      {chips.map((c) => <Link key={c.key} href={c.href} className={c.mine ? "mine" : undefined}>{c.mine && CLOCK}<span>{c.label}</span></Link>)}
    </nav>);
}
