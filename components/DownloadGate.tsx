"use client";
// Downloads after today's free ones (REWARDS on). A tap on any "Download" link of this paper first asks /api/pass:
// a free one left (or the paper already theirs) → the download starts as before; none left → this sheet. Without
// JavaScript the download route itself sends the page here with ?gate=dl. Retyped papers ask from DownloadPdf.
import { useEffect, useRef, useState } from "react";
import { REWARDS, FREE } from "@/lib/passRule";
import type { Lang } from "@/lib/i18n";
import RewardGate from "./RewardGate";
import { adDemo, demoGateOnce } from "@/lib/adDemo";
import { plusHere } from "@/lib/plusClient";

const Dl = <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>;
const X = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>;

/** For retyped papers (the PDF is made in the browser): true = go ahead. Opens the sheet when none are left. */
export async function mayDownload(paper: string): Promise<boolean> {
  if (plusHere()) return true; // the download route still checks Plus itself (its cookie)
  // ad demo mode: the first download of each paper shows the ad choice, so it can be tried at once
  if (adDemo()) { if (demoGateOnce(`dl:${paper}`)) { dispatchEvent(new CustomEvent("rw:dl-gate")); return false; } return true; }
  if (!REWARDS) return true;
  try {
    const j = await (await fetch("/api/pass", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "dl", paper }) })).json();
    if (j.ok === false) { dispatchEvent(new CustomEvent("rw:dl-gate")); return false; }
  } catch { /* offline or down: never block */ }
  return true;
}

export default function DownloadGate({ paper, file, lang }: { paper: string; file: boolean; lang: Lang }) {
  const [open, setOpen] = useState(false); const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!REWARDS && !adDemo()) return;
    const u = new URL(location.href);
    if (u.searchParams.get("gate") === "dl") { u.searchParams.delete("gate"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); setOpen(true); }
    const show = () => setOpen(true); addEventListener("rw:dl-gate", show);
    const tap = async (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>(`a[href="/api/download/${paper}"]`);
      if (!a || e.metaKey || e.ctrlKey || e.button) return; e.preventDefault();
      if (await mayDownload(paper)) location.href = a.href;
    };
    document.addEventListener("click", tap);
    return () => { removeEventListener("rw:dl-gate", show); document.removeEventListener("click", tap); };
  }, [paper]);
  useEffect(() => {
    if (!open) return; box.current?.querySelector<HTMLButtonElement>(".rg-ad")?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [open]);
  if ((!REWARDS && !adDemo()) || !open) return null;
  const go = () => { setOpen(false); location.href = file ? `/api/download/${paper}` : `/paper/${paper}?dl=1`; };
  return (
    <div className="rg-wrap" onClick={() => setOpen(false)}>
      <div ref={box} className="rg-sheet" role="dialog" aria-modal="true" aria-label={lang === "hi" ? "डाउनलोड" : "Download"} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="rg-x" aria-label={lang === "hi" ? "बंद करें" : "Close"} onClick={() => setOpen(false)}>{X}</button>
        <RewardGate kind="dl" paper={paper} of={FREE.dl} lang={lang} icon={<span className="rg-dl">{Dl}</span>} onOpen={go} />
      </div>
    </div>
  );
}
