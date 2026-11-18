"use client";
import { useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { SuggestList, useSuggestBox } from "../SearchSuggest";

export default function SkySearch({ lang, total, yearsFrom, yearsTo }: { lang: Lang; total: number; yearsFrom?: number; yearsTo?: number }) {
  const router = useRouter(); const hi = lang === "hi";
  const sb = useSuggestBox(lang, (h) => router.push(h)); const q = sb.q;
  // the greeting follows the clock. All versions are in the page and the right one is shown before the first paint
  // (html[data-tod], set by the inline script in app/layout.tsx), so the box never changes size after loading.
  const G: Record<string, string> = hi
    ? { today: "आज क्या रिवाइज़ कर रहे हैं?", morning: "सुप्रभात। आज क्या रिवाइज़ कर रहे हैं?", afternoon: "नमस्ते। आज क्या रिवाइज़ कर रहे हैं?", evening: "शुभ संध्या। आज क्या रिवाइज़ कर रहे हैं?", night: "शुभ संध्या। आज रात क्या रिवाइज़ कर रहे हैं?", late: "देर रात तक पढ़ाई? आज रात क्या रिवाइज़ कर रहे हैं?" }
    : { today: "What are you revising today?", morning: "Good morning. What are you revising today?", afternoon: "Good afternoon. What are you revising today?", evening: "Good evening. What are you revising today?", night: "Good evening. What are you revising tonight?", late: "Up late? What are you revising tonight?" };
  const greet = Object.entries(G).map(([k, v]) => <span key={k} className="g" data-g={k}>{v}</span>);
  return (
    <>
      <div className="sky-greet">{greet}<small>{hi ? `${total.toLocaleString("en-IN")} पेपर` : `${total.toLocaleString("en-IN")} papers`}{yearsFrom && yearsTo ? (hi ? ` · ${yearsFrom}–${yearsTo}` : ` across ${yearsTo - yearsFrom + 1} years, ${yearsFrom}–${yearsTo}`) : ""}</small></div>
      <form className="sky-ask" style={{ position: "relative" }} role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/papers?q=${encodeURIComponent(q.trim())}`); }}>
        <label className="sr" htmlFor="sky-q">{hi ? "पेपर खोजें" : "Search papers"}</label>
        <input id="sky-q" type="search" value={q} onChange={(e) => sb.setQ(e.target.value)} onKeyDown={sb.onKeyDown} onFocus={() => sb.setOpen(true)} onBlur={() => sb.setOpen(false)} autoComplete="off" role="combobox" aria-expanded={sb.open && sb.list.length > 0} aria-autocomplete="list" enterKeyHint="search" placeholder={hi ? "जैसे Physics 2025" : "e.g. Physics 2025"} />
        <SuggestList q={q} lang={lang} open={sb.open} list={sb.list} active={sb.active} setActive={sb.setActive} onPick={(x) => { sb.setOpen(false); router.push(x.href); }} />
        <button type="submit" aria-label={hi ? "खोजें" : "Search"}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></button>
      </form>
    </>
  );
}
