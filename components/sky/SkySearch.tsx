"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";

export default function SkySearch({ lang, total, yearsFrom, yearsTo }: { lang: Lang; total: number; yearsFrom?: number; yearsTo?: number }) {
  const router = useRouter(); const [q, setQ] = useState(""); const hi = lang === "hi";
  const [greet, setGreet] = useState(hi ? "आज क्या रिवाइज़ कर रहे हैं?" : "What are you revising today?");
  useEffect(() => {
    const h = new Date().getHours(); const pick = document.cookie.match(/(?:^|; )sky=(day|sunset|night)/)?.[1]; const night = pick ? pick === "night" : h >= 19 || h < 5;
    setGreet(hi ? (h < 5 ? "देर रात तक पढ़ाई? " : h < 12 ? "सुप्रभात। " : h < 17 ? "नमस्ते। " : "शुभ संध्या। ") + (night ? "आज रात क्या रिवाइज़ कर रहे हैं?" : "आज क्या रिवाइज़ कर रहे हैं?")
      : (h < 5 ? "Up late? " : h < 12 ? "Good morning. " : h < 17 ? "Good afternoon. " : "Good evening. ") + (night ? "What are you revising tonight?" : "What are you revising today?"));
  }, [hi]);
  return (
    <>
      <div className="sky-greet">{greet}<small>{hi ? `${total.toLocaleString("en-IN")} पेपर` : `${total.toLocaleString("en-IN")} papers`}{yearsFrom && yearsTo ? (hi ? ` · ${yearsFrom}–${yearsTo}` : ` across ${yearsTo - yearsFrom + 1} years, ${yearsFrom}–${yearsTo}`) : ""}</small></div>
      <form className="sky-ask" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/papers?q=${encodeURIComponent(q.trim())}`); }}>
        <label className="sr" htmlFor="sky-q">{hi ? "पेपर खोजें" : "Search papers"}</label>
        <input id="sky-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" placeholder={hi ? "जैसे “Chemistry 2025” या “GATE CSE”" : "Try “Chemistry 2025” or “GATE CSE”"} />
        <button type="submit" aria-label={hi ? "खोजें" : "Search"}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></button>
      </form>
    </>
  );
}
