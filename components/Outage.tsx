"use client";
// When Rewind itself is down (D1's daily limit used up, the server not answering), a calm full-screen note instead of a
// half-working app: pages without papers, menus without options. It checks again on its own and reloads once Rewind is
// back. Offline is not this: the service worker's offline page handles that. The admin keeps the real pages.
import { useCallback, useEffect, useState } from "react";

export default function Outage() {
  const [down, setDown] = useState(false); const [busy, setBusy] = useState(false);
  const check = useCallback(async () => {
    if (!navigator.onLine) return;
    setBusy(true);
    let ok = true;
    try { const r = await fetch("/api/status", { cache: "no-store" }); ok = r.ok && (await r.json().catch(() => ({}))).ok !== false; }
    catch { ok = !navigator.onLine; } // online but no answer at all: the server is down
    setBusy(false);
    setDown((was) => { if (was && ok) location.reload(); return !ok; });
  }, []);
  useEffect(() => {
    if (location.pathname.startsWith("/admin")) return;
    check();
    const seen = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [check]);
  useEffect(() => {
    if (!down) return;
    document.documentElement.style.overflow = "hidden";
    const t = window.setInterval(check, 20_000);
    return () => { clearInterval(t); document.documentElement.style.overflow = ""; };
  }, [down, check]);
  if (!down) return null;
  const hi = document.documentElement.lang === "hi";
  return (
    <div className="out" role="alert">
      <div className="out-card">
        <span className="out-ico" aria-hidden>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17.5 19H7a5 5 0 1 1 1.6-9.74A6 6 0 0 1 20 11.5a3.75 3.75 0 0 1-2.5 7.5Z" /><path d="M10 13.5h4" /></svg>
        </span>
        <h2>{hi ? "हम जल्द लौटेंगे" : "We'll be right back"}</h2>
        <p>{hi ? "सर्वर भी छोटा स्टडी ब्रेक ले रहे हैं। बस थोड़ा रुकिए — हमारे लौटते ही पेज अपने आप खुल जाएगा।" : "Even servers need a study break. Hang tight — this page picks up the moment we're back."}</p>
        <button className="out-btn" onClick={check} disabled={busy}>{busy ? (hi ? "देख रहे हैं…" : "Checking…") : (hi ? "फिर से कोशिश करें" : "Try again")}</button>
      </div>
    </div>);
}
