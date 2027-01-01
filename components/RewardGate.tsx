"use client";
// The choice after today's free papers: a short ad unlocks this paper for good, or Plus (coming soon) for no ads at all.
// Used in Revi and in the download sheet. The site's own pieces: a white card with the sky→sun hairline, the ink button.
import { useEffect, useState } from "react";
import { watchAd } from "@/lib/rewarded";
import type { PassKind } from "@/lib/passRule";
import { PLUS_ON } from "@/lib/site";
import { ADS_ON } from "@/lib/passRule";
import type { Lang } from "@/lib/i18n";
import "./reward.css";
import "./ads.css";
import { adDemo } from "@/lib/adDemo";
import { track } from "@/lib/track";

const T = {
  en: { revi: (n: number) => `${n} free papers used today`, dl: (n: number) => `${n} free downloads used today`, ad: "Watch a short ad", wait: "Loading ad…",
    plusRevi: "Support Rewind", plusDl: "Support Rewind", soon: "Soon", again: "Free again tomorrow", onlyPlus: "Our thank-you: no daily limit for 30 days. Or come back tomorrow, it's free again.", skip: "Watch till the end to unlock.", err: "That didn't work. Please try again." },
  hi: { revi: (n: number) => `आज के ${n} फ़्री पेपर हो गए`, dl: (n: number) => `आज के ${n} फ़्री डाउनलोड हो गए`, ad: "छोटा-सा ऐड देखें", wait: "ऐड आ रहा है…",
    plusRevi: "Rewind को सपोर्ट करें", plusDl: "Rewind को सपोर्ट करें", soon: "जल्द", again: "कल फिर फ़्री", onlyPlus: "शुक्रिया के तौर पर 30 दिन कोई रोज़ की लिमिट नहीं। या कल फिर आएँ, फ़्री है।", skip: "अनलॉक के लिए ऐड पूरा देखें।", err: "नहीं हो पाया। फिर से कोशिश करें।" },
};
const Play = <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>;

export default function RewardGate({ kind, paper, of, lang, icon, auth, onOpen }: {
  kind: PassKind; paper: string; of: number; lang: Lang; icon: React.ReactNode;
  auth?: () => Promise<Record<string, string>>; onOpen: () => void;
}) {
  const t = T[lang === "hi" ? "hi" : "en"]; const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  // No ad unit yet (the site is not approved to show ads): offering "watch a short ad" would be a button that can
  // play nothing, so the card shows the wait and Plus instead. Set after mount, so the demo can still turn it on.
  useEffect(() => track("limit"), []);
  const [canAd, setCanAd] = useState(ADS_ON);
  useEffect(() => { if (!ADS_ON && adDemo()) setCanAd(true); }, []);
  const watch = async () => {
    if (busy) return; setBusy(true); setMsg("");
    try {
      if ((await watchAd()) === "closed") { setMsg(t.skip); return; }
      if (adDemo()) { onOpen(); return; } // demo: unlocked here only, nothing counted on the server
      const r = await fetch("/api/pass", { method: "POST", headers: { "content-type": "application/json", ...(auth ? await auth() : {}) }, body: JSON.stringify({ kind, paper, ad: true }) });
      if (r.ok) onOpen(); else setMsg(t.err);
    } catch { setMsg(t.err); } finally { setBusy(false); }
  };
  return (
    <div className="rg">
      <span className="rg-ico" aria-hidden="true">{icon}</span>
      <b className="rg-h">{kind === "revi" ? t.revi(of) : t.dl(of)}</b>
      {canAd && <button type="button" className="rg-ad" onClick={watch} disabled={busy} aria-busy={busy}>{Play}{busy ? t.wait : t.ad}</button>}
      {PLUS_ON
        ? <a className="rg-plus" href="/plus?plan=month"><span className="rg-tag">Plus</span>{kind === "revi" ? t.plusRevi : t.plusDl}<em>₹29</em></a>
        : <button type="button" className="rg-plus" disabled><span className="rg-tag">Plus</span>{kind === "revi" ? t.plusRevi : t.plusDl}<em>{t.soon}</em></button>}
      <small className="rg-sub">{canAd ? t.again : t.onlyPlus}</small>
      {msg && <p className="rg-msg" role="status">{msg}</p>}
    </div>
  );
}
