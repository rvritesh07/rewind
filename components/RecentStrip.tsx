"use client";
// "Recently viewed" on the home page: the papers last opened on this device (with their first page), shown only when
// there are any, with a way to clear them (and the kept searches). What's kept on the phone can go stale (a paper
// renamed, hidden or removed), so the papers are checked against the site first. Signed in, the lists also come from
// the account (lib/recentSync.ts), so what was opened on the laptop shows on the phone.
import Link from "@/components/Link";
import { useEffect, useRef, useState } from "react";
import { clearRecent, clearSearches, readRecent, removeRecent, writeRecent, type Recent } from "@/lib/recent";
import { PaperThumb } from "./ClientBits";
import { clearRecentEverywhere, dropRecentEverywhere } from "@/lib/recentSync";
import type { Lang } from "@/lib/i18n";

export function RecentStrip({ lang }: { lang: Lang }) {
  const [list, setList] = useState<Recent[]>([]);
  const stale = useRef(false); // set by "Clear history", so a check still on its way can't write the old list back
  useEffect(() => {
    const all = readRecent(); if (!all.length) return;
    setList(all.slice(0, 4)); // show what's on the phone at once (no late pop-in), then bring it up to date in place
    let live = true;
    fetch(`/api/papers/brief?ids=${all.map((r) => r.id).join(",")}`).then((r) => (r.ok ? r.json() : null)).then((d: { papers: { id: string; title: string; sub: string }[] } | null) => {
      if (!d || !live || stale.current) return;
      const fresh = new Map(d.papers.map((p) => [p.id, p]));
      const here = new Set(readRecent().map((r) => r.id)); // one removed while the check was on its way stays removed
      const kept = all.filter((r) => fresh.has(r.id) && here.has(r.id)).map((r) => ({ ...r, ...fresh.get(r.id)! }));
      writeRecent(kept); setList(kept.slice(0, 4));
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  // the account's list arrived (lib/recentSync.ts): show it
  useEffect(() => {
    const f = () => { if (stale.current) return; setList(readRecent().slice(0, 4)); };
    window.addEventListener("rw-recent", f); return () => window.removeEventListener("rw-recent", f);
  }, []);
  if (!list.length) return null;
  const hi = lang === "hi";
  const clear = () => { stale.current = true; clearRecent(); clearSearches(); setList([]); clearRecentEverywhere(); };
  // one paper off the list: the next one kept on the device slides up into its place
  const drop = (id: string) => { removeRecent(id); setList(readRecent().slice(0, 4)); dropRecentEverywhere(id); };
  return (
    <section className="rw-sec" aria-labelledby="recent-h"><div className="wrap">
      <div className="rw-sec-head">
        <h2 id="recent-h">{hi ? "हाल में देखे गए" : "Recently viewed"} <span>{hi ? "जो पेपर आपने हाल में खोले।" : "Papers you opened lately."}</span></h2>
        <button type="button" className="rw-link" onClick={clear}>{hi ? "हिस्ट्री हटाएँ" : "Clear history"}</button>
      </div>
      <ul className="rw-pgrid">
        {list.map((r, i) => (
          <li key={r.id}>
            <Link className="rw-pcard" href={`/paper/${r.id}`} prefetch={false}>
              <span className="rw-pc-pic"><PaperThumb id={r.id} wide first={i < 2} fallback={<span className="rw-cv-head"><strong>{r.title.toUpperCase()}</strong></span>} /></span>
              <span className="rw-pc-t"><b>{r.title}</b><small>{r.sub}</small></span>
            </Link>
            <button type="button" className="rw-pc-x" onClick={() => drop(r.id)} aria-label={hi ? `${r.title} को हाल में देखे गए से हटाएँ` : `Remove ${r.title} from recently viewed`}>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </li>))}
      </ul>
    </div></section>);
}
