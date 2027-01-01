"use client";
// Cloudflare Turnstile. Most visitors never see it: it runs in the background and only shows a box when Cloudflare wants a tap.
import { useEffect, useRef, useState } from "react";
import { hush } from "./StatusBox";

type TS = { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void; remove: (id: string) => void };
declare global { interface Window { turnstile?: TS; __rwHumanWait?: Promise<boolean>; __rwHumanDone?: (ok: boolean) => void } }

export const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";
let loading: Promise<void> | null = null;
export function loadTurnstile() {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (!loading) loading = new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.async = true; s.defer = true;
    s.onload = () => res(); s.onerror = () => { loading = null; rej(new Error("Turnstile failed to load")); }; document.head.appendChild(s);
  });
  return loading;
}

/** A Turnstile widget. Gives a fresh token through onToken; resetKey changes make it run again (tokens are single-use). */
export function Turnstile({ onToken, onNeedTap, action, appearance = "always", resetKey = 0, className = "" }: { onToken: (t: string) => void; onNeedTap?: () => void; action?: string; appearance?: "always" | "interaction-only" | "execute"; resetKey?: number; className?: string }) {
  const el = useRef<HTMLDivElement>(null); const id = useRef<string>(""); const cb = useRef(onToken); cb.current = onToken; const tap = useRef(onNeedTap); tap.current = onNeedTap;
  const [blocked, setBlocked] = useState(false); const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!SITE_KEY) return; let gone = false;
    loadTurnstile().then(() => {
      if (gone || !el.current || !window.turnstile) return;
      id.current = window.turnstile.render(el.current, { sitekey: SITE_KEY, action, appearance, theme: "auto", size: "flexible", callback: (t: string) => cb.current(t), "expired-callback": () => cb.current(""), "error-callback": () => { cb.current(""); tap.current?.(); }, "before-interactive-callback": () => tap.current?.(), "unsupported-callback": () => tap.current?.() });
    }).catch(() => { if (!gone) { setBlocked(true); tap.current?.(); } }); // the background check's card slides up with it // an ad blocker or a bad connection: say so, or the check waits forever
    return () => { gone = true; if (id.current && window.turnstile) try { window.turnstile.remove(id.current); } catch { /* already gone */ } };
  }, [action, appearance, again]);
  useEffect(() => { if (resetKey && id.current && window.turnstile) { cb.current(""); window.turnstile.reset(id.current); } }, [resetKey]);
  if (!SITE_KEY) return null;
  if (blocked) return (
    <div className={`ts-box ts-blocked ${className}`} role="alert">
      <p>The security check didn&apos;t load. If you use an ad blocker, allow this site, or check your connection.</p>
      <button type="button" className="rw-btn line" onClick={() => { setBlocked(false); setAgain((n) => n + 1); }}>Try again</button>
    </div>);
  return <div ref={el} className={`ts-box ${className}`} />;
}

const hasFlag = () => typeof document !== "undefined" && /(?:^|;\s*)rw_hv=1/.test(document.cookie);
export async function sendHumanToken(token: string) {
  const r = await fetch("/api/human", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
  return r.ok;
}
/** Resolves once this browser holds a valid "human" pass (or right away when Turnstile isn't set up). */
export function ensureHuman(): Promise<boolean> {
  if (!SITE_KEY || hasFlag() || !navigator.onLine) return Promise.resolve(true); // offline: only kept copies can answer, nothing to check
  if (!window.__rwHumanWait) {
    window.__rwHumanWait = new Promise<boolean>((res) => { window.__rwHumanDone = res; window.dispatchEvent(new Event("rw-need-human")); });
  }
  return window.__rwHumanWait;
}

/** Mounted once in the layout: quietly gets the pass when a paper, download or upload first needs it.
 *  Only when Cloudflare wants a tap does a small card slide up. */
export function HumanGate() {
  const [need, setNeed] = useState(false); const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!SITE_KEY) return;
    // Only when something needs the pass (opening or downloading a paper, uploading): Cloudflare's check downloads
    // ~1.7 MB, so running it on every page load made every page slower on phones.
    const go = () => { if (!hasFlag()) setNeed(true); };
    window.addEventListener("rw-need-human", go);
    if (window.__rwHumanWait) go(); // something asked before this was listening (a paper page opening at once)
    return () => window.removeEventListener("rw-need-human", go);
  }, []);
  if (!need) return null;
  return (
    <div className={`hg ${visible ? "show" : ""}`} role="dialog" aria-label="Quick check">
      <p>Quick check that you&apos;re a student, not a bot</p>
      <Turnstile appearance="interaction-only" action="human" onNeedTap={() => { hush(); setVisible(true); }} onToken={async (t) => {
        if (!t) return;
        const ok = await sendHumanToken(t);
        window.__rwHumanDone?.(ok); window.__rwHumanWait = undefined; setNeed(!ok); setVisible(!ok);
      }} />
    </div>
  );
}
