"use client";
// Big "share with your class" bar on every paper page: WhatsApp first (that's where papers travel), then the phone's own share sheet / copy link.
import { useState } from "react";
import { IWa } from "./Icons";
import type { Lang } from "@/lib/i18n";

export default function ShareBar({ url, text, lang }: { url: string; text: string; lang: Lang }) {
  const hi = lang === "hi"; const [done, setDone] = useState(false);
  const wa = `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
  const more = async () => {
    try {
      if (navigator.share) { await navigator.share({ title: text, text, url }); return; }
      await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000);
    } catch { /* cancelled */ }
  };
  return (
    <div className="shbar">
      <div className="shbar-t"><b>{hi ? "क्लास ग्रुप में भेजें" : "Send it to your class group"}</b><span>{hi ? "एक टैप में — दोस्तों को भी मिल जाएगा" : "One tap — help your friends prepare too"}</span></div>
      <div className="shbar-b">
        <a className="shbar-wa" href={wa} target="_blank" rel="noopener"><IWa />{hi ? "WhatsApp पर शेयर करें" : "Share on WhatsApp"}</a>
        <button type="button" className="shbar-more" onClick={more} aria-label={hi ? "और तरीके से शेयर करें" : "More ways to share"}>
          {done ? (hi ? "कॉपी हुआ ✓" : "Copied ✓") : <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></svg>}
        </button>
      </div>
    </div>
  );
}
