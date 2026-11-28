"use client";
// A bottom sheet you pull down to close, like the phone's own sheets: it follows the finger, the page behind lightens as
// it goes, and on letting go it either glides away (pulled far enough, or flicked) or springs back. It can be pulled
// by its top (`handle`, spread on the handle and header) or by its content (`scroller`) when that is scrolled to the
// top. The backdrop (the sheet's parent, or `dim()`) gets --sheet-dim, 1 → 0, to lighten with it. Phones only; on
// wider screens close() just closes. Used by Revi, the account menu, Share and the upload notices.
import { useCallback, useEffect, useRef, type RefObject } from "react";

const PHONE = "(max-width: 640px)";
const isPhone = () => typeof window !== "undefined" && window.matchMedia(PHONE).matches;

export function useSheetDrag(sheet: RefObject<HTMLElement>, scroller: RefObject<HTMLElement>, onClose: () => void, open: boolean, dim?: () => HTMLElement | null) {
  const g = useRef<{ y0: number; y: number; t: number; v: number; on: boolean } | null>(null);
  const set = (d: number, ms = 0, ease = "") => {
    const el = sheet.current; if (!el) return;
    el.style.transition = ms ? `transform ${ms}ms ${ease}` : "none";
    el.style.transform = d ? `translateY(${d}px)` : "";
    const wrap = dim ? dim() : el.parentElement;
    if (wrap) { wrap.style.transition = ms ? `background-color ${ms}ms ${ease}` : "none"; wrap.style.setProperty("--sheet-dim", String(Math.max(0, 1 - d / (el.offsetHeight || 1)))); }
  };
  const away = useCallback(() => { // glide down and close
    const el = sheet.current; if (!el || !isPhone()) { onClose(); return; }
    set(el.offsetHeight + 20, 260, "cubic-bezier(.3,.6,.4,1)"); setTimeout(onClose, 250);
  }, [onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (y: number) => { g.current = { y0: y, y, t: performance.now(), v: 0, on: true }; };
  const move = (y: number) => {
    const p = g.current; if (!p) return; const now = performance.now();
    p.v = 0.8 * ((y - p.y) / Math.max(1, now - p.t)) + 0.2 * p.v; p.y = y; p.t = now; // px per ms, smoothed
    set(Math.max(0, y - p.y0));
  };
  const end = () => {
    const p = g.current; g.current = null; if (!p) return;
    const d = Math.max(0, p.y - p.y0), h = sheet.current?.offsetHeight || 600;
    if (d > h * 0.25 || (p.v > 0.5 && d > 12)) away();
    else set(0, 340, "cubic-bezier(.2,1.15,.35,1)"); // back, with a soft spring
  };

  // a sheet that is hidden rather than removed (the account menu) opens next time where it should
  useEffect(() => { if (!open) set(0); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // the top of the sheet (handle and header): pointer events, except on its buttons
  const handle = {
    onPointerDown: (e: React.PointerEvent) => { if (!isPhone() || (e.target as HTMLElement).closest("button")) return; e.currentTarget.setPointerCapture(e.pointerId); start(e.clientY); },
    onPointerMove: (e: React.PointerEvent) => { if (g.current) move(e.clientY); },
    onPointerUp: end, onPointerCancel: end,
  };
  // the content: a downward pull while it is scrolled to the top moves the sheet instead of the page
  useEffect(() => {
    const sc = scroller.current; if (!open || !sc) return;
    let y0 = 0, armed = false;
    const ts = (e: TouchEvent) => { y0 = e.touches[0].clientY; armed = isPhone() && sc.scrollTop <= 0; };
    const tm = (e: TouchEvent) => {
      const y = e.touches[0].clientY;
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
