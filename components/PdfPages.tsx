"use client";
// The paper's PDF drawn as plain pages inside the page (pdf.js), never handed to the phone's own PDF viewer (whose
// menu has "Download" and "Save as PDF", around the free-download limit):
//  - works on phones (most phone browsers can't show a PDF inside a page at all),
//  - scrolling scrolls the page, and a tap on a page (or "Full screen") opens Rewind's own reader: the paper alone on a
//    dark screen, pinch or double-tap to zoom, the page number as you go, Back to close — like a phone's PDF app.
// Pages are drawn only when they come near the screen, so a 70-page paper doesn't freeze a cheap phone.
// It still waits for the background human check before asking for the file. If anything fails, "Try again".
// Signed out, only the first page is clear (the top of a one-page paper): the rest are drawn small and blurred, so the
// paper's shape shows but not its words, under a card to sign in free. Signing in shows every page.
import { useCallback, useEffect, useRef, useState } from "react";
import { ensureHuman } from "./Turnstile";
import { loadPdfReader } from "@/lib/pdfReader";
import AdSlot from "./AdSlot";
import { auth } from "@/lib/authClient";
import "./reader.css";

type Doc = { numPages: number; getPage: (n: number) => Promise<PdfPage>; destroy: () => void };
type PdfPage = { getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void> }; cleanup: () => void };

const FULL = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>;

export default function PdfPages({ src, title, hi = false }: { src: string; title: string; hi?: boolean }) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [sizes, setSizes] = useState<number[]>([]); // height / width of each page
  const [state, setState] = useState<"wait" | "load" | "ok" | "fail">("wait");
  const [pct, setPct] = useState(0); const [tryN, setTryN] = useState(0);
  const [full, setFull] = useState<number | null>(null); // the reader is open at this page
  const [locked, setLocked] = useState(false); // signed out: page 1 only
  useEffect(() => {
    void auth.getSession().then(({ data }) => setLocked(!data.session)).catch(() => {});
    const off = auth.onAuthStateChange((_e, ses) => setLocked(!ses)); return () => off.data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let live = true; let d: Doc | null = null;
    (async () => {
      await ensureHuman(); if (!live) return; setState("load");
      const pdfjs = await loadPdfReader() as unknown as { GlobalWorkerOptions: { workerSrc: string }; getDocument: (o: object) => { promise: Promise<Doc>; onProgress?: (p: { loaded: number; total: number }) => void } };
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
      const task = pdfjs.getDocument({ url: src, isEvalSupported: false, disableFontFace: false });
      task.onProgress = (p) => { if (p.total) setPct(Math.min(99, Math.round((p.loaded / p.total) * 100))); };
      d = await task.promise; if (!live) { d.destroy(); return; }
      // show the pages as soon as the first one's shape is known (the others usually match), then correct any that differ
      const first = await d.getPage(1); const v = first.getViewport({ scale: 1 }); const r = v.height / v.width;
      if (!live) return; setSizes(Array(d.numPages).fill(r)); setDoc(d); setState("ok");
      for (let i = 2; i <= d.numPages && live; i++) {
        const vv = (await d.getPage(i)).getViewport({ scale: 1 }); const ri = vv.height / vv.width;
        if (Math.abs(ri - r) > 0.01 && live) setSizes((s) => s.map((x, k) => (k === i - 1 ? ri : x)));
      }
    })().catch(() => { if (live) setState("fail"); });
    return () => { live = false; d?.destroy(); };
  }, [src, tryN]);

  if (state === "fail") return (
    <div className="pv-fail">
      <p className="pv-msg">{hi ? "पेपर नहीं खुल सका। इंटरनेट देखकर फिर कोशिश करें।" : "The paper didn't open. Check your connection and try again."}</p>
      <button type="button" className="pv-full" onClick={() => { setState("wait"); setPct(0); setTryN((n) => n + 1); }}>{hi ? "फिर कोशिश करें" : "Try again"}</button>
    </div>);
  if (state !== "ok" || !doc) return (
    <div className="pv-wait" role="status" aria-busy="true" aria-label="Loading the paper">
      <div className="pv-sheet"><span className="sk w60" /><span className="sk w40" /><span className="sk" /><span className="sk" /><span className="sk w80" /><span className="sk" /><span className="sk w60" /></div>
      <div className="pv-bar"><i style={{ width: `${state === "load" ? Math.max(pct, 8) : 3}%` }} /></div>
      <p className="pv-pct">{hi ? "पेपर खुल रहा है" : "Loading paper"}{state === "load" && pct > 0 ? ` · ${pct}%` : "…"}</p>
    </div>);
  const fullLabel = hi ? "फ़ुल स्क्रीन" : "Full screen";
  const one = sizes.length === 1, page = (r: number, i: number, blur = false) => <PageCanvas key={i} doc={doc} n={i + 1} ratio={r} total={sizes.length} blur={blur} onOpen={() => setFull(i + 1)} />;
  return (
    <div className="pv" role="region" aria-label={title}>
      <div className="pv-top"><span>{sizes.length} {hi ? "पेज" : one ? "page" : "pages"}</span>
        {!(locked && one) && <button type="button" className="pv-full" onClick={() => setFull(1)}>{FULL}{fullLabel}</button>}</div>
      {!locked ? sizes.map((r, i) => page(r, i))
        : <>{page(sizes[0], 0)}<div className={`pv-lock${one ? " half" : ""}`} style={one ? { marginTop: `calc(-${(sizes[0] * 55).toFixed(2)}% - clamp(8px, 1.6vw, 14px))` } : undefined}>{one ? <div className="pv-veil" style={{ aspectRatio: `1 / ${sizes[0] * 0.55}` }} /> : sizes.slice(1).map((r, i) => page(r, i + 1, true))}<SignInCard pages={sizes.length} hi={hi} /></div></>}
      {!locked && <button type="button" className="pv-full pv-full-end" onClick={() => setFull(1)}>{FULL}{fullLabel}</button>}
      {full !== null && <Reader page={pdfPage(doc)} sizes={locked ? sizes.slice(0, 1) : sizes} start={locked ? 1 : full} title={title} hi={hi} onClose={() => setFull(null)} />}
    </div>);
}

/** Over the blurred pages: what signing in gives, in one line, and the two ways in (back to this paper after). */
function SignInCard({ pages, hi }: { pages: number; hi: boolean }) {
  const next = typeof location !== "undefined" ? `&next=${encodeURIComponent(location.pathname)}` : "";
  return (
    <div className="pv-gate-layer"><div className="pv-gate" role="group" aria-label={hi ? "पूरा पेपर देखें" : "See the whole paper"}>
      <b>{hi ? (pages > 1 ? `सभी ${pages} पेज देखें` : "पूरा पेपर देखें") : pages > 1 ? `See all ${pages} pages` : "See the whole paper"}</b>
      <p>{hi ? "फ़्री में साइन इन करें: हर पेपर पूरा पढ़ें, सेव करें और Revi से पूछें।" : "Sign in free to read every paper in full, save papers and ask Revi."}</p>
      <div className="pv-gate-acts">
        <a className="rw-btn ink" href={`/account?mode=signin${next}`}>{hi ? "साइन इन" : "Sign in"}</a>
        <a className="rw-btn line" href={`/account?mode=signup${next}`}>{hi ? "फ़्री अकाउंट बनाएँ" : "Create free account"}</a>
      </div>
    </div></div>);
}

/** Draws page n of the paper into a canvas `w` CSS pixels wide (× screen sharpness, capped near 8 MP so a cheap phone
 *  keeps its memory). Draws off screen first and swaps in, so there's never a blank flash. */
async function drawPage(doc: Doc, n: number, c: HTMLCanvasElement, w: number) {
  const pg = await doc.getPage(n); const dpr = Math.min(2, window.devicePixelRatio || 1); const base = pg.getViewport({ scale: 1 });
  let scale = (w * dpr) / base.width; const px = base.width * base.height * scale * scale;
  if (px > 8e6) scale *= Math.sqrt(8e6 / px);
  const vp = pg.getViewport({ scale }); const off = document.createElement("canvas"); off.width = Math.floor(vp.width); off.height = Math.floor(vp.height);
  await pg.render({ canvasContext: off.getContext("2d")!, viewport: vp }).promise; pg.cleanup();
  c.width = off.width; c.height = off.height; c.getContext("2d")!.drawImage(off, 0, 0);
}

function PageCanvas({ doc, n, ratio, total, blur = false, onOpen }: { doc: Doc; n: number; ratio: number; total: number; blur?: boolean; onOpen: () => void }) {
  const box = useRef<HTMLButtonElement & HTMLDivElement>(null); const cv = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const el = box.current; if (!el) return; let done = false;
    const io = new IntersectionObserver(async (es) => {
      if (done || !es.some((e) => e.isIntersecting)) return; done = true; io.disconnect();
      // blurred: drawn only 60 px wide, so there are no words to un-blur
      try { await drawPage(doc, n, cv.current!, blur ? 60 : el.clientWidth || 600); setDrawn(true); } catch { done = false; }
    }, { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [doc, n, blur]);
  if (blur) return <div ref={box} className={`pv-page pv-blur${drawn ? " on" : ""}`} style={{ aspectRatio: `1 / ${ratio}` }} aria-hidden="true"><canvas ref={cv} /></div>;
  return (
    <button type="button" ref={box} className={`pv-page${drawn ? " on" : ""}`} style={{ aspectRatio: `1 / ${ratio}` }} onClick={onOpen} aria-label={`Page ${n} of ${total}, open full screen`}>
      <canvas ref={cv} aria-hidden="true" />
      <span className="pv-n">{n} / {total}</span>
    </button>);
}

// ---- the full-screen reader --------------------------------------------------------------------------------------
const ZMIN = 1, ZMAX = 4;
const clampZ = (z: number) => Math.min(ZMAX, Math.max(ZMIN, z));

type PageFn = (n: number, w: number, root: React.RefObject<HTMLDivElement | null>) => React.ReactNode;
function Reader({ page: pageOf, sizes, start, title, hi, onClose }: { page: PageFn; sizes: number[]; start: number; title: string; hi: boolean; onClose: () => void }) {
  const sc = useRef<HTMLDivElement>(null); const col = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1); const zr = useRef(1); // zr: the zoom right now (mid-pinch), zoom: the settled one (redraws)
  const [base, setBase] = useState(0); // the page width at 100%
  const [page, setPage] = useState(start);
  const total = sizes.length;

  // open: own the screen, Back closes (a history step), Esc closes; the page underneath stops scrolling
  const closing = useRef(onClose); closing.current = onClose;
  useEffect(() => {
    history.pushState({ ...(history.state || {}), rwReader: 1 }, "");
    const pop = () => closing.current(); addEventListener("popstate", pop);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") history.back(); }; addEventListener("keydown", key);
    const html = document.documentElement; const was = html.style.overflow; html.style.overflow = "hidden"; html.dataset.sheets = "reader";
    return () => { removeEventListener("popstate", pop); removeEventListener("keydown", key); html.style.overflow = was; delete html.dataset.sheets; };
  }, []);
  const close = () => history.back();

  // page width at 100%: the screen's width less a small margin, at most a comfortable reading width on computers
  useEffect(() => {
    const fit = () => { const w = Math.min(sc.current?.clientWidth || innerWidth, document.documentElement.clientWidth || innerWidth); setBase(Math.min(w - 16, 920)); };
    fit(); addEventListener("resize", fit); return () => removeEventListener("resize", fit);
  }, []);
  // jump to the page that was tapped
  useEffect(() => {
    if (!base) return; const el = col.current?.children[start - 1] as HTMLElement | undefined;
    if (el && sc.current) sc.current.scrollTop = el.offsetTop - 8;
  }, [base, start]);

  // zoom to z keeping the point (cx, cy) on screen (relative to the scroller) where it is
  const zoomTo = useCallback((z: number, cx?: number, cy?: number) => {
    const s = sc.current, c = col.current; if (!s || !c || !base) return;
    z = clampZ(z); const k = z / zr.current; if (Math.abs(k - 1) < 0.001) return;
    const px = cx ?? s.clientWidth / 2, py = cy ?? s.clientHeight / 2;
    const x = s.scrollLeft + px, y = s.scrollTop + py;
    zr.current = z; c.style.width = `${base * z}px`;
    s.scrollLeft = x * k - px; s.scrollTop = y * k - py;
  }, [base]);
  // after a zoom settles: redraw the pages sharp at the new size
  const settle = useRef(0);
  const zoomDone = useCallback(() => { clearTimeout(settle.current); settle.current = window.setTimeout(() => setZoom(zr.current), 180); }, []);

  // two fingers: pinch to zoom around the fingers; one quick double tap: 2× there, or back to fit
  useEffect(() => {
    const s = sc.current; if (!s) return;
    let pinch: { d: number; z: number } | null = null; let lastTap = 0, tapX = 0, tapY = 0, moved = false;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t: TouchList) => { const r = s.getBoundingClientRect(); return [(t[0].clientX + t[1].clientX) / 2 - r.left, (t[0].clientY + t[1].clientY) / 2 - r.top]; };
    const ts = (e: TouchEvent) => { moved = false; if (e.touches.length === 2) { pinch = { d: dist(e.touches), z: zr.current }; } };
    const tm = (e: TouchEvent) => { moved = true; if (pinch && e.touches.length === 2) { e.preventDefault(); const [mx, my] = mid(e.touches); zoomTo(pinch.z * (dist(e.touches) / pinch.d), mx, my); } };
    const te = (e: TouchEvent) => {
      if (pinch && e.touches.length < 2) { pinch = null; zoomDone(); return; }
      if (moved || e.changedTouches.length !== 1 || e.touches.length) return;
      const t = e.changedTouches[0], now = Date.now(), r = s.getBoundingClientRect();
      if (now - lastTap < 300 && Math.hypot(t.clientX - tapX, t.clientY - tapY) < 30) {
        e.preventDefault(); lastTap = 0; zoomTo(zr.current > 1.3 ? 1 : 2, t.clientX - r.left, t.clientY - r.top); zoomDone();
      } else { lastTap = now; tapX = t.clientX; tapY = t.clientY; }
    };
    // computers: Ctrl/⌘ + wheel (and a trackpad pinch) zooms
    const wh = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = s.getBoundingClientRect(); zoomTo(zr.current * Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top); zoomDone(); };
    s.addEventListener("touchstart", ts, { passive: true }); s.addEventListener("touchmove", tm, { passive: false });
    s.addEventListener("touchend", te, { passive: false }); s.addEventListener("wheel", wh, { passive: false });
    return () => { s.removeEventListener("touchstart", ts); s.removeEventListener("touchmove", tm); s.removeEventListener("touchend", te); s.removeEventListener("wheel", wh); };
  }, [zoomTo, zoomDone]);

  // which page is in view (the one covering the screen's upper third)
  useEffect(() => {
    const s = sc.current, c = col.current; if (!s || !c) return; let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const y = s.scrollTop + s.clientHeight / 3; let n = 1;
      for (let i = 0; i < c.children.length; i++) { if ((c.children[i] as HTMLElement).offsetTop <= y) n = i + 1; else break; }
      setPage(n);
    }); };
    s.addEventListener("scroll", on, { passive: true }); return () => { s.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className="rd" role="dialog" aria-modal="true" aria-label={title}>
      <div className="rd-top">
        <button type="button" className="rd-btn" onClick={close} aria-label={hi ? "बंद करें" : "Close"}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg></button>
        <b className="rd-title">{title}</b>
        <span className="rd-n" aria-live="polite">{page} / {total}</span>
      </div>
      <div ref={sc} className="rd-sc">
        <div ref={col} className="rd-col" style={{ width: base ? `${base * zr.current}px` : "100%" }}>
          {base > 0 && sizes.map((r, i) => <div key={i} className="rd-slot" style={{ aspectRatio: `1 / ${r}` }}>{pageOf(i + 1, base * zoom, sc)}</div>)}
        </div>
      </div>
      <AdSlot spot="C" name="Inside the full-screen reader" className="in-reader" />
    </div>);
}

function ReaderPage({ doc, n, w, root }: { doc: Doc; n: number; w: number; root: React.RefObject<HTMLDivElement | null> }) {
  const box = useRef<HTMLDivElement>(null); const cv = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false); const at = useRef(0); // the width it was last drawn at
  useEffect(() => {
    const el = box.current; if (!el) return; let busy = false;
    const io = new IntersectionObserver(async (es) => {
      if (busy || !es.some((e) => e.isIntersecting) || Math.abs(at.current - w) < 2) return; busy = true;
      try { await drawPage(doc, n, cv.current!, w); at.current = w; setDrawn(true); } catch { /* next time it comes into view */ } finally { busy = false; }
    }, { root: root.current, rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [doc, n, w, root]);
  return (
    <div ref={box} className={`rd-page${drawn ? " on" : ""}`}>
      <canvas ref={cv} aria-label={`Page ${n}`} />
    </div>);
}
const pdfPage = (doc: Doc): PageFn => (n, w, root) => <ReaderPage doc={doc} n={n} w={w} root={root} />;

/** Opens a PDF by its address (the same way the paper page does: after the background human check). */
async function openPdf(src: string, onPct?: (p: number) => void): Promise<{ doc: Doc; sizes: number[] }> {
  await ensureHuman();
  const pdfjs = await loadPdfReader() as unknown as { GlobalWorkerOptions: { workerSrc: string }; getDocument: (o: object) => { promise: Promise<Doc>; onProgress?: (p: { loaded: number; total: number }) => void } };
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
  const task = pdfjs.getDocument({ url: src, isEvalSupported: false }); task.onProgress = (p) => { if (p.total && onPct) onPct(Math.round((p.loaded / p.total) * 100)); };
  const doc = await task.promise; const sizes: number[] = [];
  for (let i = 1; i <= doc.numPages; i++) { const v = (await doc.getPage(i)).getViewport({ scale: 1 }); sizes.push(v.height / v.width); }
  return { doc, sizes };
}

/** "View original" on a retyped paper: the pages it was typed from, in the same full-screen reader — never handed to
 *  the phone's own PDF viewer. `src`: the original PDF; `scan`: its clean page pictures (when no PDF was kept). */
export function OriginalButton({ src, scan, title, hi = false }: { src?: string; scan?: { src: string; w: number; h: number }[]; title: string; hi?: boolean }) {
  const [open, setOpen] = useState(false); const [st, setSt] = useState<"" | "load" | "fail">("");
  const [pdf, setPdf] = useState<{ doc: Doc; sizes: number[] } | null>(null);
  const go = async () => {
    if (!src || pdf) { setOpen(true); return; }
    setSt("load");
    try { setPdf(await openPdf(src)); setSt(""); setOpen(true); } catch { setSt("fail"); }
  };
  useEffect(() => () => pdf?.doc.destroy(), [pdf]);
  const label = hi ? "मूल पेपर देखें" : "View original";
  const what = `${title} · ${hi ? "मूल" : "original"}`;
  return (<>
    <button type="button" className="pv-full pv-orig" onClick={go} disabled={st === "load"} aria-busy={st === "load"}>{FULL}{st === "load" ? (hi ? "खुल रहा है…" : "Opening…") : st === "fail" ? (hi ? "फिर कोशिश करें" : "Try again") : label}</button>
    {open && pdf && <Reader page={pdfPage(pdf.doc)} sizes={pdf.sizes} start={1} title={what} hi={hi} onClose={() => setOpen(false)} />}
    {open && !pdf && scan?.length ? <Reader sizes={scan.map((x) => x.h / Math.max(1, x.w))} start={1} title={what} hi={hi} onClose={() => setOpen(false)}
      // eslint-disable-next-line @next/next/no-img-element
      page={(n) => <div className="rd-page on"><img src={scan[n - 1].src} alt={`Page ${n}`} loading="lazy" decoding="async" /></div>} /> : null}
  </>);
}
