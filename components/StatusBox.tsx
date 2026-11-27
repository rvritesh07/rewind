"use client";
// What is happening after a tap. While something loads ("Searching papers…", "Opening paper…") the page dims and
// blurs a little and a small card in the middle says so; it goes once the new page has really drawn (not just its
// grey placeholder). A done message ("✓ Saved to your list") is a small note at the bottom that doesn't block anything.
// Anything can show one with say(); taps on paper links, download links and search forms show theirs on their own.
import { useEffect, useRef, useState } from "react";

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
      const d = (e as CustomEvent<Msg>).detail; clear(); setM(d);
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
  return (
    <div className={`sbox${shown ? " on" : ""}${busy ? " busy" : " ok"}`} role="status" aria-live="polite" onClick={busy ? () => setShown(false) : undefined}>
      {m && <div className="sbox-card">{busy ? <i aria-hidden="true" /> : "✓ "}{m.text}</div>}
    </div>
  );
}
