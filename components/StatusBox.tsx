"use client";
// What is happening after a tap. While something loads ("Searching papers…", "Opening paper…") the page dims and
// blurs a little and a small card in the middle says so; it goes once the new page has really drawn (not just its
// grey placeholder). Everything else (a done message like "Saved to your list", a paper that went live, "Link copied")
// is a toast: it drops in from the top like a phone's own notification, says it, and goes by itself (or swipe it up).
// Anything can show one with toast() (or say(…, { ok: true })); taps on paper links, download links and search forms
// show their busy message on their own.
import { useEffect, useRef, useState } from "react";
import Link from "@/components/Link";

export type Toast = { text: string; sub?: string; kind?: "ok" | "info" | "warn" | "wait"; href?: string; act?: string; ms?: number; replace?: boolean };
/** A toast from the top. Several in a row wait their turn. href + act: a small button in it (View, Why…). */
export function toast(t: Toast) { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<Toast>("rw:toast", { detail: t })); }
/** Take the toast away now (and any waiting): what it said no longer holds. replace: true in toast() swaps it in place. */
export const toastOff = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event("rw:toast-off")); };

type Msg = { text: string; ok?: boolean; nav?: boolean; ms?: number };
const hi = () => typeof document !== "undefined" && document.documentElement.lang === "hi";
/** Show a message. nav: it ends when the page changes; ms: it ends after that long; ok: a short green confirmation. */
export function say(en: string, hindi: string, o: Omit<Msg, "text"> = {}) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<Msg>("rw:status", { detail: { text: hi() ? hindi : en, ...o } }));
}
/** Before going to a link picked in code (a search suggestion): the right busy message for where it leads. */
export const pickSay = (href: string) => href.startsWith("/paper/") ? say("Opening paper…", "पेपर खुल रहा है…", { nav: true }) : say("Searching papers…", "पेपर खोज रहे हैं…", { nav: true });
export const hush = () => typeof window !== "undefined" && window.dispatchEvent(new Event("rw:status-off"));

export default function StatusBox() {
  const [m, setM] = useState<Msg | null>(null); const [shown, setShown] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const clear = () => { timers.current.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers.current = []; };
    const off = () => { clear(); setShown(false); };
    const on = (e: Event) => {
      const d = (e as CustomEvent<Msg>).detail;
      if (d.ok) { toast({ text: d.text, kind: "ok", ms: d.ms }); return; } // a confirmation is a toast
      clear(); setM(d);
      // a busy message waits 150 ms, so a quick tap never flashes it; a confirmation shows at once
      timers.current.push(window.setTimeout(() => setShown(true), d.ok ? 0 : 150));
      // the new address alone isn't enough: wait until its placeholder (.sk-page / .rw-loading) has been replaced
      if (d.nav) { const from = location.href; timers.current.push(window.setInterval(() => { if (location.href !== from && !document.querySelector(".sk-page, .rw-loading")) off(); }, 100)); }
      timers.current.push(window.setTimeout(off, d.ms ?? (d.ok ? 1800 : 15000)));
    };
    // taps the box understands without any help from the page
    const click = (e: MouseEvent) => {
      // listened to before the page's own handlers (capture): Next's <Link> marks the click handled, so a listener
      // after it never saw taps on paper links
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null; if (!a || a.target === "_blank") return;
      const h = a.getAttribute("href") || "";
      if (h.startsWith("/paper/") && !location.pathname.startsWith(h.split(/[?#]/)[0])) say("Opening paper…", "पेपर खुल रहा है…", { nav: true });
      else if (h.startsWith("/api/download/")) say("Preparing download…", "डाउनलोड तैयार हो रहा है…", { ms: 1800 });
    };
    const submit = (e: SubmitEvent) => { const f = e.target as HTMLFormElement; if (f.matches?.('form[role="search"]') && f.querySelector("input")?.value.trim()) say("Searching papers…", "पेपर खोज रहे हैं…", { nav: true }); };
    addEventListener("rw:status", on); addEventListener("rw:status-off", off);
    document.addEventListener("click", click, true); document.addEventListener("submit", submit);
    return () => { clear(); removeEventListener("rw:status", on); removeEventListener("rw:status-off", off); document.removeEventListener("click", click, true); document.removeEventListener("submit", submit); };
  }, []);
  const busy = !!m && !m.ok;
  return (<>
    <div className={`sbox${shown ? " on" : ""}${busy ? " busy" : " ok"}`} role="status" aria-live="polite" onClick={busy ? () => setShown(false) : undefined}>
      {m && <div className="sbox-card">{busy ? <i aria-hidden="true" /> : "✓ "}{m.text}</div>}
    </div>
    <Toaster />
  </>);
}

const ICON: Record<NonNullable<Toast["kind"]>, React.ReactNode> = {
  ok: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  info: <><path d="M12 11v6" /><path d="M12 7.5v.01" /></>,
  warn: <><path d="M12 7v6" /><path d="M12 16.5v.01" /></>,
  wait: null,
};
// one toast at a time, the next after it; each drops in, stays a moment (longer with a button), and slides back up
function Toaster() {
  const [q, setQ] = useState<(Toast & { id: number })[]>([]); const [on, setOn] = useState(false);
  const cur = q[0]; const y0 = useRef<number | null>(null);
  const next = () => { const id = cur?.id; setOn(false); window.setTimeout(() => setQ((x) => (x[0]?.id === id ? x.slice(1) : x)), 260); };
  useEffect(() => {
    let n = 0;
    // replace: the one on screen changes its words in place ("Turning on…" → "Notifications are on")
    const f = (e: Event) => { const d = (e as CustomEvent<Toast>).detail; setQ((x) => (d.replace ? [{ ...d, id: ++n }] : [...x.slice(0, 5), { ...d, id: ++n }])); };
    const off = () => { setOn(false); window.setTimeout(() => setQ([]), 260); };
    addEventListener("rw:toast", f); addEventListener("rw:toast-off", off);
    return () => { removeEventListener("rw:toast", f); removeEventListener("rw:toast-off", off); };
  }, []);
  useEffect(() => {
    if (!cur) return; const a = requestAnimationFrame(() => setOn(true));
    const t = window.setTimeout(next, cur.ms ?? (cur.href ? 5000 : cur.sub ? 4200 : 2200));
    return () => { cancelAnimationFrame(a); clearTimeout(t); };
  }, [cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null;
  const k = cur.kind || "ok";
  return (
    <div className={`tst ${k}${on ? " on" : ""}`} role="status" aria-live="polite"
      onPointerDown={(e) => { y0.current = e.clientY; }} onPointerUp={(e) => { if (y0.current !== null && e.clientY - y0.current < -14) next(); y0.current = null; }}>
      <span className="tst-ico" aria-hidden="true">{k === "wait" ? <i className="tst-spin" /> : <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">{ICON[k]}</svg>}</span>
      <span className="tst-t"><b>{cur.text}</b>{cur.sub && <small>{cur.sub}</small>}</span>
      {cur.href && <Link className="tst-a" href={cur.href} onClick={next}>{cur.act || "View"}</Link>}
    </div>
  );
}
