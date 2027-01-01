"use client";
// What a tap on a "Download" link meets: first an account (reading stays open to everyone), then today's free downloads
// of that account — a tap asks /api/pass: a free one left (or the paper already theirs) → the download starts; none left →
// this sheet. A link opened on its own is sent here with ?gate=dl, which is the same as a tap. Retyped papers ask from DownloadPdf.
import { useEffect, useRef, useState } from "react";
import { FREE } from "@/lib/passRule";
import type { Lang } from "@/lib/i18n";
import RewardGate from "./RewardGate";
import { adDemo, demoGateOnce } from "@/lib/adDemo";
import { authHeader } from "./feedbackSend";
import { track } from "@/lib/track";
import { hush, say, toast } from "./StatusBox";
import { ensureHuman } from "./Turnstile";

const Dl = <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>;
const X = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>;

/** Asks for this paper on the student's account: the ticket its link needs, or null when a sheet opened instead (not
 *  signed in, or none of today's left). "" when we couldn't be asked: a retyped paper, made in the browser, goes ahead. */
export async function mayDownload(paper: string): Promise<string | null> {
  const ask = (e: string) => { dispatchEvent(new CustomEvent(e)); return null; };
  const h = await authHeader(); if (!h.authorization) return ask("rw:dl-signin"); // reading stays open to everyone
  if (adDemo() && demoGateOnce(`dl:${paper}`)) return ask("rw:dl-gate"); // ad demo: each paper's first download shows the choice
  try {
    const r = await fetch("/api/pass", { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify({ kind: "dl", paper }) });
    if (r.status === 401) return ask("rw:dl-signin");
    const j = await r.json(); if (j.ok === false) return ask("rw:dl-gate");
    return j.t || "";
  } catch { return ""; }
}

export default function DownloadGate({ paper, file, lang }: { paper: string; file: boolean; lang: Lang }) {
  const [open, setOpen] = useState(false); const [why, setWhy] = useState<"limit" | "signin">("limit"); const box = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const start = async () => {
    if (busy.current) return; busy.current = true;
    say("Preparing download…", "डाउनलोड तैयार हो रहा है…");
    const t = await mayDownload(paper);
    // the "not a robot" pass first, here: without it the link leaves for /verify, and the student is left there
    if (t) { await ensureHuman(); location.href = `/api/download/${paper}?t=${t}`; dispatchEvent(new Event("rw:downloaded")); }
    hush(); busy.current = false;
    if (t === "") toast({ text: lang === "hi" ? "डाउनलोड शुरू नहीं हो पाया। फिर से कोशिश करें।" : "Couldn't start the download. Please try again.", kind: "warn" });
  };
  useEffect(() => {
    const u = new URL(location.href);
    if (u.searchParams.get("gate") === "dl") { u.searchParams.delete("gate"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); void start(); }
    const show = () => { setWhy("limit"); setOpen(true); }; addEventListener("rw:dl-gate", show);
    const ask = () => { setWhy("signin"); setOpen(true); track("signin"); }; addEventListener("rw:dl-signin", ask);
    const tap = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>(`a[href="/api/download/${paper}"]`);
      if (!a || e.metaKey || e.ctrlKey || e.button) return; e.preventDefault();
      void start();
    };
    document.addEventListener("click", tap);
    return () => { removeEventListener("rw:dl-gate", show); removeEventListener("rw:dl-signin", ask); document.removeEventListener("click", tap); };
  }, [paper]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return; box.current?.querySelector<HTMLButtonElement>(".rg-ad")?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [open]);
  if (!open) return null;
  const go = () => { setOpen(false); if (file) void start(); else location.href = `/paper/${paper}?dl=1`; };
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
          : <RewardGate kind="dl" paper={paper} of={FREE.dl} lang={lang} icon={<span className="rg-dl">{Dl}</span>} auth={authHeader} onOpen={go} />}
      </div>
    </div>
  );
}
