"use client";
// What a tap on a "Download" link meets: first an account (reading stays open to everyone), then, with REWARDS on,
// today's free downloads — a tap asks /api/pass:
// a free one left (or the paper already theirs) → the download starts as before; none left → this sheet. Without
// JavaScript the download route itself sends the page here with ?gate=dl. Retyped papers ask from DownloadPdf.
import { useEffect, useRef, useState } from "react";
import { REWARDS, FREE } from "@/lib/passRule";
import type { Lang } from "@/lib/i18n";
import RewardGate from "./RewardGate";
import { adDemo, demoGateOnce } from "@/lib/adDemo";
import { plusHere } from "@/lib/plusClient";
import { client } from "@/lib/authClient";

/** Downloading needs an account. Reading a paper on the site stays open to everyone. */
const signedIn = async () => { try { return Boolean((await client.auth.getSession())?.data.session?.access_token); } catch { return false; } };

const Dl = <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>;
const X = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>;

/** For retyped papers (the PDF is made in the browser): true = go ahead. Opens the sheet when none are left. */
export async function mayDownload(paper: string): Promise<boolean> {
  if (!(await signedIn())) { dispatchEvent(new CustomEvent("rw:dl-signin")); return false; }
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
  const [open, setOpen] = useState(false); const [why, setWhy] = useState<"limit" | "signin">("limit"); const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const u = new URL(location.href);
    if (u.searchParams.get("gate") === "dl") { u.searchParams.delete("gate"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); setOpen(true); }
    const show = () => { setWhy("limit"); setOpen(true); }; addEventListener("rw:dl-gate", show);
    const ask = () => { setWhy("signin"); setOpen(true); }; addEventListener("rw:dl-signin", ask);
    const tap = async (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>(`a[href="/api/download/${paper}"]`);
      if (!a || e.metaKey || e.ctrlKey || e.button) return; e.preventDefault();
      if (await mayDownload(paper)) location.href = a.href;
    };
    document.addEventListener("click", tap);
    return () => { removeEventListener("rw:dl-gate", show); removeEventListener("rw:dl-signin", ask); document.removeEventListener("click", tap); };
  }, [paper]);
  useEffect(() => {
    if (!open) return; box.current?.querySelector<HTMLButtonElement>(".rg-ad")?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [open]);
  if (!open) return null;
  const go = () => { setOpen(false); location.href = file ? `/api/download/${paper}` : `/paper/${paper}?dl=1`; };
  return (
    <div className="rg-wrap" onClick={() => setOpen(false)}>
      <div ref={box} className="rg-sheet" role="dialog" aria-modal="true" aria-label={lang === "hi" ? "डाउनलोड" : "Download"} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="rg-x" aria-label={lang === "hi" ? "बंद करें" : "Close"} onClick={() => setOpen(false)}>{X}</button>
        {why === "signin"
          ? <div className="rg">
              <span className="rg-ico" aria-hidden="true"><span className="rg-dl">{Dl}</span></span>
              <b className="rg-h">{lang === "hi" ? "डाउनलोड के लिए साइन इन करें" : "Sign in to download"}</b>
              <a className="rg-plus" href="/account">{lang === "hi" ? "मुफ़्त अकाउंट बनाएँ" : "Create a free account"}</a>
              <small className="rg-sub">{lang === "hi" ? "पढ़ना सबके लिए मुफ़्त है — साइन इन सिर्फ़ डाउनलोड के लिए।" : "Reading stays free for everyone — an account is only needed to download."}</small>
            </div>
          : <RewardGate kind="dl" paper={paper} of={FREE.dl} lang={lang} icon={<span className="rg-dl">{Dl}</span>} onOpen={go} />}
      </div>
    </div>
  );
}
