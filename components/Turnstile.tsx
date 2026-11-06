"use client";
// Cloudflare Turnstile. Most visitors never see it: it runs in the background and only shows a box when Cloudflare wants a tap.
import { useEffect, useRef, useState } from "react";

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
export function Turnstile({ onToken, action, appearance = "always", resetKey = 0, className = "" }: { onToken: (t: string) => void; action?: string; appearance?: "always" | "interaction-only" | "execute"; resetKey?: number; className?: string }) {
  const el = useRef<HTMLDivElement>(null); const id = useRef<string>(""); const cb = useRef(onToken); cb.current = onToken;
  useEffect(() => {
    if (!SITE_KEY) return; let gone = false;
    loadTurnstile().then(() => {
      if (gone || !el.current || !window.turnstile) return;
      id.current = window.turnstile.render(el.current, { sitekey: SITE_KEY, action, appearance, theme: "auto", size: "flexible", callback: (t: string) => cb.current(t), "expired-callback": () => cb.current(""), "error-callback": () => cb.current("") });
    }).catch(() => {});
    return () => { gone = true; if (id.current && window.turnstile) try { window.turnstile.remove(id.current); } catch { /* already gone */ } };
  }, [action, appearance]);
  useEffect(() => { if (resetKey && id.current && window.turnstile) { cb.current(""); window.turnstile.reset(id.current); } }, [resetKey]);
  if (!SITE_KEY) return null;
  return <div ref={el} className={`ts-box ${className}`} />;
}

const hasFlag = () => typeof document !== "undefined" && /(?:^|;\s*)rw_hv=1/.test(document.cookie);
export async function sendHumanToken(token: string) {
  const r = await fetch("/api/human", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
  return r.ok;
}
/** Resolves once this browser holds a valid "human" pass (or right away when Turnstile isn't set up). */
export function ensureHuman(): Promise<boolean> {
  if (!SITE_KEY || hasFlag()) return Promise.resolve(true);
  if (!window.__rwHumanWait) {
    window.__rwHumanWait = new Promise<boolean>((res) => { window.__rwHumanDone = res; window.dispatchEvent(new Event("rw-need-human")); });
  }
  return window.__rwHumanWait;
}

/** Mounted once in the layout: quietly gets the pass in the background so downloads just work. */
export function HumanGate() {
  const [need, setNeed] = useState(false); const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!SITE_KEY) return;
    const go = () => { if (!hasFlag()) setNeed(true); };
    const t = setTimeout(go, 1200); // after the page has settled
    window.addEventListener("rw-need-human", go);
    return () => { clearTimeout(t); window.removeEventListener("rw-need-human", go); };
  }, []);
  if (!need) return null;
  return (
    <div className={`hg ${visible ? "show" : ""}`} role="dialog" aria-label="Quick check">
      <p>Quick check that you&apos;re a student, not a bot</p>
      <Turnstile appearance="interaction-only" action="human" onToken={async (t) => {
        if (!t) { setVisible(true); return; }
        const ok = await sendHumanToken(t);
        window.__rwHumanDone?.(ok); window.__rwHumanWait = undefined; setNeed(!ok); setVisible(!ok);
      }} />
      <BeforeInteractive onShow={() => setVisible(true)} />
    </div>
  );
}
// Turnstile in "interaction-only" mode only shows itself when needed; watch for it so our wrapper becomes visible too.
function BeforeInteractive({ onShow }: { onShow: () => void }) {
  useEffect(() => {
    const iv = setInterval(() => { const f = document.querySelector<HTMLIFrameElement>(".hg iframe"); if (f && f.offsetHeight > 30) { onShow(); clearInterval(iv); } }, 400);
    return () => clearInterval(iv);
  }, [onShow]);
  return null;
}
