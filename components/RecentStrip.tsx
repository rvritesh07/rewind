"use client";
// "Pick up where you left off": the last few papers opened on this device, shown on the home page only when there are any.
// What's kept on the phone can go stale (a paper renamed, hidden or removed), so it is checked against the site first.
import Link from "@/components/Link";
import { useEffect, useState } from "react";
import { readRecent, writeRecent, type Recent } from "@/lib/recent";
import type { Lang } from "@/lib/i18n";

export function RecentStrip({ lang }: { lang: Lang }) {
  const [list, setList] = useState<Recent[]>([]);
  useEffect(() => {
    const all = readRecent(); if (!all.length) return;
    setList(all.slice(0, 4)); // show what's on the phone at once (no late pop-in), then bring it up to date in place
    let live = true;
    fetch(`/api/papers/brief?ids=${all.map((r) => r.id).join(",")}`).then((r) => (r.ok ? r.json() : null)).then((d: { papers: { id: string; title: string; sub: string }[] } | null) => {
      if (!d || !live) return;
      const fresh = new Map(d.papers.map((p) => [p.id, p]));
      const kept = all.filter((r) => fresh.has(r.id)).map((r) => ({ ...r, ...fresh.get(r.id)! }));
      writeRecent(kept); setList(kept.slice(0, 4));
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!list.length) return null;
  const hi = lang === "hi";
  return (
    <div className="recent-strip" aria-label={hi ? "हाल में खोले गए पेपर" : "Recently opened papers"}>
      <div className="rs-head"><b>{hi ? "जहाँ छोड़ा था, वहीं से" : "Pick up where you left off"}</b></div>
      <ul>{list.map((r) => <li key={r.id}><Link href={`/paper/${r.id}`} prefetch={false}><b>{r.title}</b><small>{r.sub}</small></Link></li>)}</ul>
    </div>);
}
