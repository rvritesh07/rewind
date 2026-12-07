"use client";
// When Rewind itself is down (D1's daily limit used up, the server not answering), a calm full-screen note instead of a
// half-working app: pages without papers, menus without options. Saved papers still open (the service worker keeps
// them on the phone), so the note leads there, and on the saved list and a paper it steps aside: they just work.
// It checks again on its own and comes back once Rewind does. Offline is not this: the service worker's offline page
// handles that. The admin keeps the real pages.
import { useCallback, useEffect, useState } from "react";
import { readSaved } from "@/lib/savedSync";
import Anim from "@/components/Anim";

const reading = () => /^\/(saved$|paper\/)/.test(location.pathname); // pages the phone keeps a copy of

export default function Outage() {
  const [down, setDown] = useState(false); const [busy, setBusy] = useState(false);
  const check = useCallback(async () => {
    if (!navigator.onLine) return;
    setBusy(true);
    let ok = true;
    try { const r = await fetch("/api/status", { cache: "no-store" }); ok = r.ok && (await r.json().catch(() => ({}))).ok !== false; }
    catch { ok = !navigator.onLine; } // online but no answer at all: the server is down
    setBusy(false);
    setDown((was) => { if (was && ok && !reading()) location.reload(); return !ok; });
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
    const t = window.setInterval(check, 20_000);
    // while down, links load as whole pages so the service worker can answer with the copy kept on the phone
    const hard = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href^='/']") as HTMLAnchorElement | null;
      if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault(); e.stopPropagation(); location.assign(a.getAttribute("href")!);
    };
    document.addEventListener("click", hard, true);
    const full = !reading(); if (full) document.documentElement.style.overflow = "hidden";
    return () => { clearInterval(t); document.removeEventListener("click", hard, true); if (full) document.documentElement.style.overflow = ""; };
  }, [down, check]);
  if (!down) return null;
  const hi = document.documentElement.lang === "hi";
  if (reading()) return null;
  const saved = readSaved().length > 0;
  return (
    <div className="out" role="alert">
      <div className="out-card">
        <Anim name="offline" size={120} />
        <h2>{hi ? "हम जल्द लौटेंगे" : "We'll be right back"}</h2>
        <p>{hi ? "सर्वर भी छोटा स्टडी ब्रेक ले रहे हैं। बस थोड़ा रुकिए — हमारे लौटते ही पेज अपने आप खुल जाएगा।" : "Even servers need a study break. Hang tight — this page picks up the moment we're back."}</p>
        {saved && <a className="out-btn" href="/saved">{hi ? "सेव किए पेपर पढ़ें" : "Read your saved papers"}</a>}
        <button className={saved ? "out-btn out-btn-2" : "out-btn"} onClick={check} disabled={busy}>{busy ? (hi ? "देख रहे हैं…" : "Checking…") : (hi ? "फिर से कोशिश करें" : "Try again")}</button>
      </div>
    </div>);
}
