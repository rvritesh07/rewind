"use client";
// The paper's PDF drawn as plain pages inside the page (pdf.js), instead of the browser's built-in PDF box:
//  - works on phones (most phone browsers can't show a PDF inside a page at all),
//  - scrolling scrolls the page, not a small box, and pinch-zoom works like on any page,
//  - no drawing/editing toolbar to get lost in.
// Pages are drawn only when they come near the screen, so a 70-page paper doesn't freeze a cheap phone.
// It still waits for the background human check before asking for the file. If anything fails, the old built-in viewer
// and an "open the PDF" link take over.
import { useEffect, useRef, useState } from "react";
import { ensureHuman } from "./Turnstile";

type Doc = { numPages: number; getPage: (n: number) => Promise<PdfPage>; destroy: () => void };
type PdfPage = { getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void> }; cleanup: () => void };

export default function PdfPages({ src, title, openLabel }: { src: string; title: string; openLabel: string }) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [sizes, setSizes] = useState<number[]>([]); // height / width of each page
  const [state, setState] = useState<"wait" | "load" | "ok" | "fail">("wait");
  const [pct, setPct] = useState(0);
  useEffect(() => {
    let live = true; let d: Doc | null = null;
    (async () => {
      await ensureHuman(); if (!live) return; setState("load");
      const pdfjs = await import("pdfjs-dist/build/pdf") as unknown as { GlobalWorkerOptions: { workerSrc: string }; getDocument: (o: object) => { promise: Promise<Doc>; onProgress?: (p: { loaded: number; total: number }) => void } };
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
      const task = pdfjs.getDocument({ url: src, isEvalSupported: false, disableFontFace: false });
      task.onProgress = (p) => { if (p.total) setPct(Math.min(99, Math.round((p.loaded / p.total) * 100))); };
      d = await task.promise; if (!live) { d.destroy(); return; }
      // page shapes up front (cheap), so the column has its full height before anything is drawn
      const first = await d.getPage(1); const v = first.getViewport({ scale: 1 }); const r = v.height / v.width;
      const all: number[] = [r];
      for (let i = 2; i <= d.numPages; i++) { const pg = await d.getPage(i); const vv = pg.getViewport({ scale: 1 }); all.push(vv.height / vv.width); }
      if (!live) return; setSizes(all); setDoc(d); setState("ok");
    })().catch(() => { if (live) setState("fail"); });
    return () => { live = false; d?.destroy(); };
  }, [src]);

  if (state === "fail") return (
    <div className="pv-fail">
      <iframe src={`${src}#view=FitH`} title={title} loading="lazy" />
      <a className="pv-open" href={src} target="_blank" rel="noopener">{openLabel} ↗</a>
    </div>);
  if (state !== "ok" || !doc) return (
    <div className="pv-wait" aria-busy="true" aria-label="Loading the paper">
      <div className="pv-sheet"><span className="sk w60" /><span className="sk w40" /><span className="sk" /><span className="sk" /><span className="sk w80" /><span className="sk" /><span className="sk w60" /></div>
      <div className="pv-bar"><i style={{ width: `${state === "load" ? Math.max(pct, 8) : 3}%` }} /></div>
    </div>);
  return (
    <div className="pv" aria-label={title}>
      <div className="pv-top"><span>{sizes.length} {sizes.length === 1 ? "page" : "pages"}</span><a href={src} target="_blank" rel="noopener">{openLabel} ↗</a></div>
      {sizes.map((r, i) => <PageCanvas key={i} doc={doc} n={i + 1} ratio={r} total={sizes.length} />)}
      <a className="pv-open" href={src} target="_blank" rel="noopener">{openLabel} ↗</a>
    </div>);
}

function PageCanvas({ doc, n, ratio, total }: { doc: Doc; n: number; ratio: number; total: number }) {
  const box = useRef<HTMLDivElement>(null); const cv = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const el = box.current; if (!el) return; let done = false, zoom = 1, busy = false;
    // draw at the screen's sharpness × the pinch-zoom, capped (about 8 MP a page) so a cheap phone keeps its memory
    const draw = async (z: number) => {
      if (busy) return; busy = true;
      try {
        const pg = await doc.getPage(n); const w = el.clientWidth || 600;
        const dpr = Math.min(2, window.devicePixelRatio || 1); const base = pg.getViewport({ scale: 1 });
        let scale = (w * dpr * z) / base.width; const px = base.width * base.height * scale * scale;
        if (px > 8e6) scale *= Math.sqrt(8e6 / px);
        const vp = pg.getViewport({ scale });
        const c = cv.current!; const off = document.createElement("canvas"); off.width = Math.floor(vp.width); off.height = Math.floor(vp.height);
        await pg.render({ canvasContext: off.getContext("2d")!, viewport: vp }).promise; pg.cleanup();
        c.width = off.width; c.height = off.height; c.getContext("2d")!.drawImage(off, 0, 0); zoom = z; setDrawn(true); // swap in when ready: no blank flash
      } finally { busy = false; }
    };
    const io = new IntersectionObserver(async (es) => {
      if (done || !es.some((e) => e.isIntersecting)) return; done = true; io.disconnect();
      try { await draw(1); } catch { done = false; }
    }, { rootMargin: "800px 0px" });
    io.observe(el);
    // pinch-zoomed in: redraw the pages on screen sharper once the fingers stop
    const vv = window.visualViewport; let t = 0;
    const onZoom = () => { clearTimeout(t); t = window.setTimeout(() => {
      const z = Math.min(3, Math.max(1, Math.round((vv?.scale || 1) * 2) / 2)); if (!done || z <= zoom) return;
      const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > window.innerHeight) return;
      draw(z).catch(() => {});
    }, 250); };
    vv?.addEventListener("resize", onZoom);
    return () => { io.disconnect(); vv?.removeEventListener("resize", onZoom); clearTimeout(t); };
  }, [doc, n]);
  return (
    <div ref={box} className={`pv-page${drawn ? " on" : ""}`} style={{ aspectRatio: `1 / ${ratio}` }}>
      <canvas ref={cv} aria-label={`Page ${n} of ${total}`} />
      <span className="pv-n">{n} / {total}</span>
    </div>);
}
