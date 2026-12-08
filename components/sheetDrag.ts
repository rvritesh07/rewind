"use client";
// A bottom sheet you pull down to close, like the phone's own sheets: it follows the finger, the page behind lightens as
// it goes, and on letting go it either glides away (pulled far enough, or flicked) or springs back. It can be pulled
// by its top (`handle`, spread on the handle and header) or by its content (`scroller`) when that is scrolled to the
// top. The backdrop (the sheet's parent, or `dim()`) gets --sheet-dim, 1 → 0, to lighten with it. Phones only; on
// wider screens close() just closes. Used by Revi, Share and the upload notices. side "left": a drawer that slides in
// from the left edge instead, pushed back to the left to close; "right": the same from the right edge (the menu).
import { useCallback, useEffect, useRef, type RefObject } from "react";

const PHONE = "(max-width: 640px)";
const isPhone = () => typeof window !== "undefined" && window.matchMedia(PHONE).matches;

export function useSheetDrag(sheet: RefObject<HTMLElement | null>, scroller: RefObject<HTMLElement | null>, onClose: () => void, open: boolean, dim?: () => HTMLElement | null, side: "bottom" | "left" | "right" = "bottom") {
  // the distance d is always "how far towards closed": down for a sheet, left or right for a drawer
  const hz = side !== "bottom", rev = side === "left";
  const tr = (d: number) => (hz ? `translateX(${rev ? -d : d}px)` : `translateY(${d}px)`);
  const size = (el: HTMLElement) => (hz ? el.offsetWidth : el.offsetHeight) || 1;
  const g = useRef<{ y0: number; y: number; t: number; v: number; on: boolean } | null>(null);
  const set = (d: number, ms = 0, ease = "") => {
    const el = sheet.current; if (!el) return;
    el.style.transition = ms ? `transform ${ms}ms ${ease}` : "none";
    el.style.transform = d ? tr(d) : "";
    const wrap = dim ? dim() : el.parentElement;
    if (wrap) { wrap.style.transition = ms ? `background-color ${ms}ms ${ease}` : "none"; wrap.style.setProperty("--sheet-dim", String(Math.max(0, 1 - d / size(el)))); }
  };
  const closing = useRef(false);
  const away = useCallback(() => { // glide down from where it is, then close
    const el = sheet.current; if (!el || !isPhone()) { onClose(); return; }
    if (closing.current) return; closing.current = true;
    // Web Animations, not a CSS transition: on phones the transition was reset half way by the browser after a tap on the
    // close button (the sheet slid back up and then vanished), and a fixed 250 ms timer cut it off on a busy phone.
    const m = new DOMMatrix(getComputedStyle(el).transform), from = (hz ? (rev ? -m.m41 : m.m41) : m.m42) || 0, to = size(el) + 20;
    el.getAnimations().forEach((a) => a.cancel()); // the opening rise, if it's still running
    const wrap = dim ? dim() : el.parentElement;
    wrap?.animate([{ backgroundColor: getComputedStyle(wrap).backgroundColor }, { backgroundColor: "rgba(0,0,0,0)" }], { duration: 260, easing: "ease-out", fill: "forwards" });
    const a = el.animate([{ transform: tr(from) }, { transform: tr(to) }], { duration: 260, easing: "cubic-bezier(.3,.6,.4,1)", fill: "forwards" });
    let done = false; const fin = () => { if (done) return; done = true; onClose(); };
    a.onfinish = fin; setTimeout(fin, 700); // closed even if the phone never finishes drawing it
  }, [onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (y: number) => { g.current = { y0: y, y, t: performance.now(), v: 0, on: true }; };
  const move = (y: number) => {
    const p = g.current; if (!p) return; const now = performance.now();
    p.v = 0.8 * ((y - p.y) / Math.max(1, now - p.t)) + 0.2 * p.v; p.y = y; p.t = now; // px per ms, smoothed
    set(Math.max(0, rev ? p.y0 - y : y - p.y0));
  };
  const end = () => {
    const p = g.current; g.current = null; if (!p) return;
    const d = Math.max(0, rev ? p.y0 - p.y : p.y - p.y0), h = sheet.current ? size(sheet.current) : 600, v = rev ? -p.v : p.v;
    if (d > h * 0.25 || (v > 0.5 && d > 12)) away();
    else set(0, 340, "cubic-bezier(.2,1.15,.35,1)"); // back, with a soft spring
  };

  // a sheet that is hidden rather than removed (the account menu) opens next time where it should
  useEffect(() => {
    if (open) return; closing.current = false; set(0);
    const el = sheet.current; el?.getAnimations().forEach((a) => { if (a instanceof Animation && !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)) a.cancel(); });
    const wrap = el && (dim ? dim() : el.parentElement); wrap?.getAnimations().forEach((a) => { if (!(a instanceof CSSTransition) && !(a instanceof CSSAnimation)) a.cancel(); });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // while a sheet covers the page, the home page's live grass rests (components/sky/SkyScene): drawing it kept the
  // phone too busy to answer the close button or start the glide at once
  useEffect(() => {
    if (!open || !isPhone()) return;
    const h = document.documentElement; h.dataset.sheets = String(Number(h.dataset.sheets || 0) + 1); dispatchEvent(new Event("rw-cover"));
    return () => { const n = Number(h.dataset.sheets || 1) - 1; if (n > 0) h.dataset.sheets = String(n); else delete h.dataset.sheets; dispatchEvent(new Event("rw-cover")); };
  }, [open]);

  // the top of the sheet (handle and header): pointer events, except on its buttons
  const handle = {
    onPointerDown: (e: React.PointerEvent) => { if (!isPhone() || (e.target as HTMLElement).closest("button")) return; e.currentTarget.setPointerCapture(e.pointerId); start(hz ? e.clientX : e.clientY); },
    onPointerMove: (e: React.PointerEvent) => { if (g.current) move(hz ? e.clientX : e.clientY); },
    onPointerUp: end, onPointerCancel: end,
  };
  // the content: a downward pull while it is scrolled to the top moves the sheet instead of the page
  useEffect(() => {
    const sc = scroller.current; if (!open || !sc) return;
    let y0 = 0, x0 = 0, armed = false;
    // a touch inside a smaller list that scrolls on its own (Revi's "Popular" list) scrolls that list, never the sheet
    const inner = (t: EventTarget | null) => {
      for (let el = t as HTMLElement | null; el && el !== sc; el = el.parentElement)
        if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
      return false;
    };
    const ts = (e: TouchEvent) => { y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; armed = isPhone() && (hz || sc.scrollTop <= 0) && !inner(e.target); };
    const tm = (e: TouchEvent) => {
      const y = e.touches[0].clientY, x = e.touches[0].clientX;
      if (hz) { // a drawer: a sideways swipe towards its edge moves it; an up/down one scrolls its list as usual
        if (!g.current) { if (!armed) return; const dx = rev ? x0 - x : x - x0, dy = Math.abs(y - y0); if (dy > 10 && dy > Math.abs(dx)) { armed = false; return; } if (dx < 8 || dx < dy) return; start(x0); }
        e.preventDefault(); move(x); return;
      }
      if (!g.current) { if (!armed) return; if (y - y0 < 6) { if (y < y0) armed = false; return; } start(y0); }
      e.preventDefault(); move(y);
    };
    const te = () => { armed = false; end(); };
    sc.addEventListener("touchstart", ts, { passive: true }); sc.addEventListener("touchmove", tm, { passive: false });
    sc.addEventListener("touchend", te); sc.addEventListener("touchcancel", te);
    return () => { sc.removeEventListener("touchstart", ts); sc.removeEventListener("touchmove", tm); sc.removeEventListener("touchend", te); sc.removeEventListener("touchcancel", te); };
  }, [open, scroller]); // eslint-disable-line react-hooks/exhaustive-deps

  return { handle, close: away };
}
