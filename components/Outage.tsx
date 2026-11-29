"use client";
// When Rewind itself is down (D1's daily limit used up, the server not answering), a calm full-screen note instead of a
// half-working app: pages without papers, menus without options. Saved papers still open (the service worker keeps
// them on the phone), so the note leads there, and on the saved list and a paper it shrinks to a small bar at the top.
// It checks again on its own and comes back once Rewind does. Offline is not this: the service worker's offline page
// handles that. The admin keeps the real pages.
import { useCallback, useEffect, useState } from "react";
import { readSaved } from "@/lib/savedSync";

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
  if (reading()) return (
    <div className={document.querySelector(".bnav")?.getBoundingClientRect().height ? "out-bar" : "out-bar out-bar-low"} role="status">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M17.5 19H7a5 5 0 1 1 1.6-9.74A6 6 0 0 1 20 11.5a3.75 3.75 0 0 1-2.5 7.5Z" /></svg>
      <span>{hi ? "ब्रेक पर हैं — सेव किए पेपर खुलेंगे" : "On a break — saved papers still open"}</span>
    </div>);
  const saved = readSaved().length > 0;
  return (
    <div className="out" role="alert">
      <div className="out-card">
        <span className="out-ico" aria-hidden>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17.5 19H7a5 5 0 1 1 1.6-9.74A6 6 0 0 1 20 11.5a3.75 3.75 0 0 1-2.5 7.5Z" /><path d="M10 13.5h4" /></svg>
        </span>
        <h2>{hi ? "हम जल्द लौटेंगे" : "We'll be right back"}</h2>
        <p>{hi ? "सर्वर भी छोटा स्टडी ब्रेक ले रहे हैं। बस थोड़ा रुकिए — हमारे लौटते ही पेज अपने आप खुल जाएगा।" : "Even servers need a study break. Hang tight — this page picks up the moment we're back."}</p>
        {saved && <a className="out-btn" href="/saved">{hi ? "सेव किए पेपर पढ़ें" : "Read your saved papers"}</a>}
        <button className={saved ? "out-btn out-btn-2" : "out-btn"} onClick={check} disabled={busy}>{busy ? (hi ? "देख रहे हैं…" : "Checking…") : (hi ? "फिर से कोशिश करें" : "Try again")}</button>
      </div>
    </div>);
}
