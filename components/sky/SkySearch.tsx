"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { SuggestList, useSuggestBox } from "../SearchSuggest";
import { pickSay } from "../StatusBox";
import { pushSearch } from "@/lib/recent";

export default function SkySearch({ lang }: { lang: Lang }) {
  const router = useRouter(); const hi = lang === "hi";
  // the home screen's height is fixed once (and on turning the phone), not on every resize: when the keyboard opens
  // the screen gets shorter, and a screen-tall hero would shrink and push the search window up and down
  // (a resize while nothing is being typed in is the app's own bars settling: that one is followed)
  useEffect(() => {
    const set = () => document.documentElement.style.setProperty("--hero-h", `${window.innerHeight}px`);
    const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
    const resize = () => { if (!typing()) set(); };
    set(); const turn = () => setTimeout(set, 300);
    addEventListener("orientationchange", turn); addEventListener("resize", resize);
    return () => { removeEventListener("orientationchange", turn); removeEventListener("resize", resize); };
  }, []);
  const sb = useSuggestBox(lang, (h) => { pickSay(h); router.push(h); }); const q = sb.q;
  // the greeting follows the clock. All versions are in the page and the right one is shown before the first paint
  // (html[data-tod], set by the inline script in app/layout.tsx), so the box never changes size after loading.
  const L = hi ? "विषय, पेपर कोड या यूनिवर्सिटी से खोजें" : "Search by subject, paper code or university";
  const G: Record<string, string> = { today: L, morning: L, afternoon: L, evening: L, night: L, late: L }; // one plain label (it used to greet by time of day)
  const greet = Object.entries(G).map(([k, v]) => <span key={k} className="g" data-g={k}>{v}</span>);
  return (
    <>
      <div className="sky-greet">{greet}</div>
      <form className="sky-ask" style={{ position: "relative" }} role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) { pushSearch(q); router.push(`/papers?q=${encodeURIComponent(q.trim())}`); } }}>
        <label className="sr" htmlFor="sky-q">{hi ? "पेपर खोजें" : "Search papers"}</label>
        <svg className="sky-mag" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input id="sky-q" type="search" value={q} onChange={(e) => sb.setQ(e.target.value)} onKeyDown={sb.onKeyDown} onFocus={() => sb.setOpen(true)} onBlur={() => sb.setOpen(false)} autoComplete="off" role="combobox" aria-expanded={sb.open && sb.list.length > 0} aria-autocomplete="list" enterKeyHint="search" placeholder={hi ? "विषय, कोड या यूनिवर्सिटी" : "Subject, code or university"} />
        <SuggestList q={q} lang={lang} open={sb.open} list={sb.list} active={sb.active} setActive={sb.setActive} onPick={(x) => { sb.setOpen(false); pushSearch(q); pickSay(x.href); router.push(x.href); }} />
        <button type="submit" aria-label={hi ? "पेपर ढूँढें" : "Find papers"}><span className="t">{hi ? "पेपर ढूँढें" : "Find papers"}</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></button>
      </form>
    </>
  );
}
