"use client";
// "Pick up where you left off": the last few papers opened on this device, shown on the home page only when there are any.
import Link from "next/link";
import { useEffect, useState } from "react";
import { readRecent, type Recent } from "@/lib/recent";
import type { Lang } from "@/lib/i18n";

export function RecentStrip({ lang }: { lang: Lang }) {
  const [list, setList] = useState<Recent[]>([]);
  useEffect(() => { setList(readRecent().slice(0, 4)); }, []);
  if (!list.length) return null;
  const hi = lang === "hi";
  return (
    <div className="recent-strip" aria-label={hi ? "हाल में खोले गए पेपर" : "Recently opened papers"}>
      <div className="rs-head"><b>{hi ? "जहाँ छोड़ा था, वहीं से" : "Pick up where you left off"}</b><Link href="/account">{hi ? "सब देखें" : "See all"} →</Link></div>
      <ul>{list.map((r) => <li key={r.id}><Link href={`/paper/${r.id}`}><b>{r.title}</b><small>{r.sub}</small></Link></li>)}</ul>
    </div>);
}
