"use client";
// "Recently viewed" on the home page: the papers last opened on this device (with their first page) and the last few
// searches, shown only when there are any, with a way to clear both. What's kept on the phone can go stale (a paper
// renamed, hidden or removed), so the papers are checked against the site first. Signed in, the lists also come from
// the account (lib/recentSync.ts), so what was opened on the laptop shows on the phone.
import Link from "@/components/Link";
import { useEffect, useRef, useState } from "react";
import { clearRecent, clearSearches, readRecent, readSearches, writeRecent, type Recent } from "@/lib/recent";
import { PaperThumb } from "./ClientBits";
import { clearRecentEverywhere } from "@/lib/recentSync";
import type { Lang } from "@/lib/i18n";

const CLOCK = <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;

export function RecentStrip({ lang }: { lang: Lang }) {
  const [list, setList] = useState<Recent[]>([]);
  const [qs, setQs] = useState<string[]>([]);
  const stale = useRef(false); // set by "Clear history", so a check still on its way can't write the old list back
  useEffect(() => {
    setQs(readSearches());
    const all = readRecent(); if (!all.length) return;
    setList(all.slice(0, 4)); // show what's on the phone at once (no late pop-in), then bring it up to date in place
    let live = true;
    fetch(`/api/papers/brief?ids=${all.map((r) => r.id).join(",")}`).then((r) => (r.ok ? r.json() : null)).then((d: { papers: { id: string; title: string; sub: string }[] } | null) => {
      if (!d || !live || stale.current) return;
      const fresh = new Map(d.papers.map((p) => [p.id, p]));
      const kept = all.filter((r) => fresh.has(r.id)).map((r) => ({ ...r, ...fresh.get(r.id)! }));
      writeRecent(kept); setList(kept.slice(0, 4));
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  // the account's list arrived (lib/recentSync.ts): show it
  useEffect(() => {
    const f = () => { if (stale.current) return; setList(readRecent().slice(0, 4)); setQs(readSearches()); };
    window.addEventListener("rw-recent", f); return () => window.removeEventListener("rw-recent", f);
  }, []);
  if (!list.length && !qs.length) return null;
  const hi = lang === "hi";
  const clear = () => { stale.current = true; clearRecent(); clearSearches(); setList([]); setQs([]); clearRecentEverywhere(); };
  return (
    <section className="rw-sec" aria-labelledby="recent-h"><div className="wrap">
      <div className="rw-sec-head">
        <h2 id="recent-h">{hi ? "हाल में देखे गए" : "Recently viewed"} <span>{hi ? "जो पेपर आपने खोले और जो खोजा।" : "Papers you opened and things you searched for."}</span></h2>
        <button type="button" className="rw-link" onClick={clear}>{hi ? "हिस्ट्री हटाएँ" : "Clear history"}</button>
      </div>
      {qs.length > 0 && <div className="rw-recent-q"><span>{hi ? "हाल की खोजें" : "Recent searches"}</span>
        {qs.map((q) => <Link key={q} className="rw-chip" href={`/papers?q=${encodeURIComponent(q)}`} prefetch={false}>{CLOCK}{q}</Link>)}</div>}
      {list.length > 0 && <ul className="rw-pgrid">
        {list.map((r, i) => (
          <li key={r.id}><Link className="rw-pcard" href={`/paper/${r.id}`} prefetch={false}>
            <span className="rw-pc-pic"><PaperThumb id={r.id} wide first={i < 2} fallback={<span className="rw-cv-head"><strong>{r.title.toUpperCase()}</strong></span>} /></span>
            <span className="rw-pc-t"><b>{r.title}</b><small>{r.sub}</small></span>
          </Link></li>))}
      </ul>}
    </div></section>);
}
