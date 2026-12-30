"use client";
// The only thing a suspended student sees (lib/bans, lib/authClient): the whole site is hidden behind this screen, with
// until when, and the support address to appeal. Shown on signing in, on any sign-in call, or within ten minutes of the
// next visit for someone suspended while signed in. Ends when the time is up, "Check again" finds it lifted, or the
// student goes on without an account (like any visitor who hasn't signed in).
import { useEffect, useState } from "react";
import Doodle from "@/components/Doodle";
import { leaveSuspension, recheckSuspension, suspension } from "@/lib/authClient";
import { SITE } from "@/lib/site";

const when = (iso: string, hi: boolean) => new Date(iso).toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default function Suspended() {
  const [until, setUntil] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [still, setStill] = useState(false);
  useEffect(() => {
    const f = () => setUntil(suspension()?.until ?? null);
    f(); window.addEventListener("rw-suspended", f); return () => window.removeEventListener("rw-suspended", f);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("rw-suspended", !!until);
    if (!until) return;
    const t = setTimeout(() => setUntil(suspension()?.until ?? null), Math.min(new Date(until).getTime() - Date.now() + 1000, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [until]);
  if (!until) return null;
  const hi = typeof document !== "undefined" && document.documentElement.lang === "hi";
  const forever = until >= "9999";
  const check = async () => { setBusy(true); setStill(false); const over = await recheckSuspension(); setBusy(false); if (over) location.assign("/"); else setStill(true); };
  const mail = `mailto:${SITE.support}?subject=${encodeURIComponent("Appeal: my Rewind account is suspended")}`;
  return (
    <div className="susp" role="alertdialog" aria-modal="true" aria-labelledby="susp-h" aria-describedby="susp-p">
      <div className="susp-in">
        <Doodle d="lock" />
        <h1 id="susp-h">{hi ? "आपका खाता निलंबित है" : "Your account is suspended"}</h1>
        <p id="susp-p">{forever
          ? (hi ? "इस खाते से Rewind अभी इस्तेमाल नहीं किया जा सकता।" : "You can't use Rewind with this account right now.")
          : (hi ? `यह खाता ${when(until, hi)} तक निलंबित है।` : `This account is suspended until ${when(until, hi)}.`)}
          {" "}{hi ? "अगर आपको लगता है कि यह गलती है, तो हमें लिखें।" : "If you think this is a mistake, write to us."}</p>
        <a className="rw-btn ink" href={mail} autoFocus>{hi ? "अपील करें" : "Appeal by email"}</a>
        <button type="button" className="rw-btn line" onClick={() => { leaveSuspension(); setUntil(null); }}>{hi ? "बिना खाते के आगे बढ़ें" : "Continue without an account"}</button>
        <p className="susp-mail">{SITE.support}</p>
        <button type="button" className="rw-link" onClick={check} disabled={busy}>{busy ? (hi ? "देख रहे हैं…" : "Checking…") : (hi ? "फिर से देखें" : "Check again")}</button>
        {still && <p className="susp-still" role="status">{hi ? "खाता अभी भी निलंबित है।" : "The account is still suspended."}</p>}
      </div>
    </div>);
}
