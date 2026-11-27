"use client";
// Scan a paper with the phone's camera, page after page. The page's edges are followed live (in a worker, so the
// view stays smooth); when the page is held still the outline locks and the picture takes itself. Every page comes
// out straightened and cleaned, and can be cropped, turned, re-filtered or removed before it goes to the uploader.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Found, Q4 } from "@/lib/scan/detect-core";
import type { Img, Look } from "@/lib/scan/image-core";
import type { PageOut } from "@/lib/scan/ops";
import { job, stopWorker } from "@/lib/scan/client";
import "./scanner.css";

const MAX = 16;
type Page = { id: string; raw: Blob; quad: Q4; rot: number; look: Look; flat: Blob; out: Blob; url: string; w: number; h: number };
type View = "camera" | "review" | "crop";
type Phase = "search" | "track" | "lock";
const uid = () => Math.random().toString(36).slice(2);
const FULL: Q4 = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

const T = {
  en: { search: "Looking for a page", track: "Hold steady", lock: "Got it", next: "Next page", close: "Close", auto: "Auto", flash: "Flash", gallery: "Import photos",
    shot: "Take picture", pages: (n: number) => `${n} page${n === 1 ? "" : "s"}`, done: (n: number) => `Use ${n} page${n === 1 ? "" : "s"}`, discard: "Discard",
    sure: "Discard the scanned pages?", crop: "Crop", rot: "Rotate", del: "Delete", add: "Add page", looks: { auto: "Auto", gray: "Grayscale", bw: "B&W", original: "Original" } as Record<Look, string>,
    cancel: "Cancel", save: "Done", whole: "No crop", detect: "Detect", max: `${MAX} pages max`, noCam: "Camera isn't available", noCamS: "Take a photo of each page instead — they'll be straightened and cleaned.",
    take: "Take a photo", choose: "Choose photos", working: "Working…", phoneCam: "Phone camera" },
  hi: { search: "पेज ढूँढ रहे हैं", track: "स्थिर रखें", lock: "हो गया", next: "अगला पेज", close: "बंद करें", auto: "ऑटो", flash: "फ़्लैश", gallery: "फ़ोटो चुनें",
    shot: "फ़ोटो लें", pages: (n: number) => `${n} पेज`, done: (n: number) => `${n} पेज इस्तेमाल करें`, discard: "हटाएँ",
    sure: "स्कैन किए पेज हटा दें?", crop: "क्रॉप", rot: "घुमाएँ", del: "हटाएँ", add: "पेज जोड़ें", looks: { auto: "ऑटो", gray: "ग्रे", bw: "B&W", original: "ओरिजिनल" } as Record<Look, string>,
    cancel: "रद्द करें", save: "हो गया", whole: "पूरी फ़ोटो", detect: "ढूँढें", max: `ज़्यादा से ज़्यादा ${MAX} पेज`, noCam: "कैमरा उपलब्ध नहीं है", noCamS: "हर पेज की फ़ोटो लें — वे सीधी और साफ़ हो जाएँगी।",
    take: "फ़ोटो लें", choose: "फ़ोटो चुनें", working: "हो रहा है…", phoneCam: "फ़ोन कैमरा" },
};
type Tx = typeof T.en;

export default function Scanner({ lang = "en", onDone, onClose }: { lang?: string; onDone: (files: File[]) => void; onClose: () => void }) {
  const t = lang === "hi" ? T.hi : T.en;
  const [view, setView] = useState<View>("camera");
  const [pages, setPages] = useState<Page[]>([]); const [sel, setSel] = useState(0);
  const [cam, setCam] = useState<"starting" | "on" | "off">("starting");
  const [phase, setPhase] = useState<Phase>("search"); const [justShot, setJustShot] = useState(false);
  const [auto, setAuto] = useState(true); const [torch, setTorch] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(0); const [look, setLook] = useState<Look>("auto");
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null);
  const card = useRef<HTMLDivElement>(null); const poly = useRef<SVGPolygonElement>(null); const svg = useRef<SVGSVGElement>(null); const tick = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLButtonElement>(null); const fileIn = useRef<HTMLInputElement>(null);
  const pagesRef = useRef(pages); pagesRef.current = pages;
  // live tracking (refs: these change many times a second and never re-render)
  const target = useRef<Q4 | null>(null); const shown = useRef<Q4 | null>(null); const seen = useRef(0); const fade = useRef(0);
  const hist = useRef<{ at: number; q: Q4 }[]>([]); const lockAt = useRef(0); const armed = useRef(true); const shotQ = useRef<Q4 | null>(null); const lostAt = useRef(0);
  const shooting = useRef(false); const autoRef = useRef(auto); autoRef.current = auto; const phaseRef = useRef<Phase>("search");
  const go = (p: Phase) => { if (phaseRef.current !== p) { phaseRef.current = p; setPhase(p); } };

  // ---- camera
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1920 } }, audio: false });
        if (!live) { s.getTracks().forEach((x) => x.stop()); return; }
        stream.current = s; const v = video.current!; v.srcObject = s; await v.play().catch(() => {});
        const caps = (s.getVideoTracks()[0]?.getCapabilities?.() || {}) as { torch?: boolean };
        setTorch(caps.torch ? false : null); setCam("on");
      } catch { if (live) setCam("off"); }
    })();
    const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { live = false; stream.current?.getTracks().forEach((x) => x.stop()); document.body.style.overflow = o; stopWorker(); };
  }, []);
  useEffect(() => { // rest the camera while reviewing
    const tr = stream.current?.getVideoTracks()[0]; if (tr) tr.enabled = view === "camera";
    if (view === "camera" && video.current?.paused) video.current.play().catch(() => {});
  }, [view]);
  const setTorchOn = async (on: boolean) => {
    const tr = stream.current?.getVideoTracks()[0]; if (!tr) return;
    try { await tr.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }); setTorch(on); } catch { setTorch(null); }
  };

  // where the video's pixels land inside the card (object-fit: cover)
  const layout = () => {
    const v = video.current, c = card.current; if (!v || !c || !v.videoWidth) return null;
    const cw = c.clientWidth, ch = c.clientHeight, s = Math.max(cw / v.videoWidth, ch / v.videoHeight);
    return { cw, ch, s, ox: (cw - v.videoWidth * s) / 2, oy: (ch - v.videoHeight * s) / 2, vw: v.videoWidth, vh: v.videoHeight };
  };
  const toCard = (q: Q4) => { const L = layout(); if (!L) return null; return q.map((p) => ({ x: L.ox + p.x * L.vw * L.s, y: L.oy + p.y * L.vh * L.s })); };

  // ---- a page from a full picture
  const makePage = useCallback(async (img: Img, raw: Blob, quad: Q4 | null) => {
    const r = await job<PageOut>({ op: "page", img, quad, look, rot: 0 }, [img.data.buffer]);
    const [flat, out] = await Promise.all([toBlob(r.flat, 0.92), toBlob(r.out, 0.88)]);
    const p: Page = { id: uid(), raw, quad: r.quad, rot: 0, look, flat, out, url: URL.createObjectURL(out), w: r.out.width, h: r.out.height };
    setPages((ps) => (ps.length >= MAX ? ps : [...ps, p]));
    return p;
  }, [look]);

  const shoot = useCallback(async () => {
    const v = video.current; if (!v || !v.videoWidth || shooting.current || pagesRef.current.length >= MAX) return;
    shooting.current = true; setBusy((b) => b + 1);
    try { navigator.vibrate?.(12); } catch { /* no vibration */ }
    let fresh = performance.now() - seen.current < 400 ? target.current : null;
    // the preview frame, for the little "flying into the stack" picture (and the fallback below)
    const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
    const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(v, 0, 0);
    fly(c, fresh);
    // A real photo, not a video frame: video frames are small, soft and lightly processed (why scans came out blurry).
    // ImageCapture asks the camera for a proper still at its full resolution (Chrome on Android; Safari has none, and
    // then the frame is used). The photo can frame a little differently from the preview, so its corners are found
    // again on the photo itself unless the shapes match.
    let img: Img, raw: Blob;
    const still = await takeStill(stream.current);
    if (still) {
      const pc = fitCanvas(still.bmp, still.bmp.width, still.bmp.height, 3200); still.bmp.close?.();
      if (fresh && Math.abs(pc.width / pc.height - c.width / c.height) > 0.03) fresh = null;
      img = { data: pc.getContext("2d")!.getImageData(0, 0, pc.width, pc.height).data, width: pc.width, height: pc.height }; raw = still.blob;
    } else {
      img = { data: x.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height };
      raw = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.92));
    }
    armed.current = false; shotQ.current = fresh; hist.current = []; lockAt.current = 0;
    setJustShot(true); setTimeout(() => setJustShot(false), 1600);
    try { await makePage(img, raw, fresh); } finally { shooting.current = false; setBusy((b) => b - 1); }
  }, [makePage]); // eslint-disable-line react-hooks/exhaustive-deps

  // the captured page shrinks into the page stack
  const fly = (frame: HTMLCanvasElement, q: Q4 | null) => {
    const L = layout(), c = card.current, s = slot.current; if (!L || !c || !s) return;
    const g = document.createElement("canvas"); g.width = L.cw; g.height = L.ch; g.className = "scn-ghost";
    g.getContext("2d")!.drawImage(frame, L.ox, L.oy, L.vw * L.s, L.vh * L.s);
    const pts = toCard(q || FULL)!.map((p) => ({ x: Math.min(L.cw, Math.max(0, p.x)), y: Math.min(L.ch, Math.max(0, p.y)) }));
    g.style.clipPath = `polygon(${pts.map((p) => `${p.x}px ${p.y}px`).join(",")})`;
    const bx = Math.min(...pts.map((p) => p.x)), by = Math.min(...pts.map((p) => p.y)), bw = Math.max(...pts.map((p) => p.x)) - bx, bh = Math.max(...pts.map((p) => p.y)) - by;
    const cr = c.getBoundingClientRect(), sr = s.getBoundingClientRect();
    const k = Math.min(sr.width / bw, sr.height / bh);
    g.style.transformOrigin = `${bx}px ${by}px`; c.appendChild(g);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      g.style.transform = `translate(${sr.left - cr.left - bx + (sr.width - bw * k) / 2}px, ${sr.top - cr.top - by + (sr.height - bh * k) / 2}px) scale(${k})`;
      g.style.opacity = "0.2";
    }));
    setTimeout(() => g.remove(), 620);
  };

  // ---- live edge finding: one frame at a time through the worker
  useEffect(() => {
    if (view !== "camera" || cam !== "on") return;
    let stop = false; const small = document.createElement("canvas"); const sx = small.getContext("2d", { willReadFrequently: true })!;
    const loop = async () => {
      while (!stop) {
        const v = video.current; const t0 = performance.now();
        if (v && v.videoWidth && !document.hidden) {
          const W = 256, H = Math.round((v.videoHeight / v.videoWidth) * W);
          if (small.width !== W || small.height !== H) { small.width = W; small.height = H; }
          sx.drawImage(v, 0, 0, W, H); const d = sx.getImageData(0, 0, W, H);
          const f = await job<Found | null>({ op: "detect", img: { data: d.data, width: W, height: H } }, [d.data.buffer]).catch(() => null);
          if (stop) return; react(f);
        }
        await new Promise((r) => setTimeout(r, Math.max(16, 90 - (performance.now() - t0))));
      }
    };
    loop(); return () => { stop = true; };
  }, [view, cam]); // eslint-disable-line react-hooks/exhaustive-deps

  const react = (f: Found | null) => {
    const now = performance.now();
    const ok = f && f.score >= 0.6;
    if (!ok) {
      if (!lostAt.current) lostAt.current = now;
      if (now - lostAt.current > 500) { armed.current = true; } // page taken away: ready for the next
      hist.current = []; lockAt.current = 0;
      if (now - seen.current > 350) go("search");
      return;
    }
    lostAt.current = 0; target.current = f!.quad; seen.current = now;
    if (!armed.current && shotQ.current && maxMove(f!.quad, shotQ.current) > 0.09) armed.current = true; // a different page
    if (!armed.current && !shotQ.current) armed.current = true;
    hist.current.push({ at: now, q: f!.quad }); hist.current = hist.current.filter((h) => now - h.at < 650);
    const still = hist.current.length >= 4 && now - hist.current[0].at > 420 && hist.current.every((h) => maxMove(h.q, f!.quad) < 0.016);
    if (still && f!.score >= 0.7 && armed.current && autoRef.current && pagesRef.current.length < MAX) {
      if (!lockAt.current) lockAt.current = now; go("lock");
      if (now - lockAt.current > 650) { lockAt.current = 0; void shoot(); }
    } else { lockAt.current = 0; go("track"); }
  };

  // ---- the outline glides toward the latest detection, every display frame
  useEffect(() => {
    if (view !== "camera") return; let raf = 0, last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(64, now - last); last = now;
      const want = target.current && now - seen.current < 350 && !shooting.current ? 1 : 0;
      fade.current += (want - fade.current) * Math.min(1, dt / 120);
      if (target.current) {
        if (!shown.current || fade.current < 0.05) shown.current = target.current.map((p) => ({ ...p })) as Q4;
        const k = 1 - Math.pow(0.001, dt / 1000 * 2.2); // ~ quick ease, frame-rate independent
        shown.current = shown.current.map((p, i) => ({ x: p.x + (target.current![i].x - p.x) * k, y: p.y + (target.current![i].y - p.y) * k })) as Q4;
        const pts = toCard(shown.current);
        if (pts && poly.current) {
          poly.current.setAttribute("points", pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "));
          const L = layout()!; svg.current!.setAttribute("viewBox", `0 0 ${L.cw} ${L.ch}`);
          if (tick.current) { const cx = pts.reduce((a, p) => a + p.x, 0) / 4, cy = pts.reduce((a, p) => a + p.y, 0) / 4; tick.current.style.transform = `translate(${cx}px, ${cy}px)`; }
        }
      }
      if (svg.current) svg.current.style.opacity = fade.current.toFixed(3);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- photos from the gallery (or when there's no camera)
  const fromFiles = async (list: FileList | null) => {
    const fs = Array.from(list || []).filter((f) => f.type.startsWith("image/")).slice(0, MAX - pagesRef.current.length); if (!fs.length) return;
    setBusy((b) => b + 1);
    try {
      for (const f of fs) {
        const bmp = await createImageBitmap(f, { imageOrientation: "from-image" } as ImageBitmapOptions);
        const c = fitCanvas(bmp, bmp.width, bmp.height, 2600); bmp.close?.();
        const img = { data: c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height };
        const raw = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.9));
        await makePage(img, raw, null);
      }
      setSel(Math.max(0, pagesRef.current.length - 1)); setView("review");
    } finally { setBusy((b) => b - 1); }
  };

  // ---- editing a page
  const redo = async (i: number, ch: Partial<Pick<Page, "quad" | "rot" | "look">>) => {
    const p = pagesRef.current[i]; if (!p) return; setBusy((b) => b + 1);
    try {
      const n = { ...p, ...ch }; let flat = p.flat, outImg: Img;
      if (ch.quad || ch.rot !== undefined) {
        const img = await blobImg(p.raw);
        const r = await job<PageOut>({ op: "page", img, quad: n.quad, look: n.look, rot: n.rot, exact: true }, [img.data.buffer]);
        flat = await toBlob(r.flat, 0.92); outImg = r.out;
      } else {
        const fi = await blobImg(p.flat); outImg = await job<Img>({ op: "look", flat: fi, look: n.look }, [fi.data.buffer]);
      }
      const out = await toBlob(outImg, 0.88); URL.revokeObjectURL(p.url);
      const np: Page = { ...n, flat, out, url: URL.createObjectURL(out), w: outImg.width, h: outImg.height };
      setPages((ps) => ps.map((x) => (x.id === p.id ? np : x)));
    } finally { setBusy((b) => b - 1); }
  };
  const del = (i: number) => setPages((ps) => { const c = ps.filter((_, k) => k !== i); URL.revokeObjectURL(ps[i].url); setSel(Math.max(0, Math.min(i, c.length - 1))); if (!c.length) setView("camera"); return c; });
  const close = () => { if (pagesRef.current.length && !window.confirm(t.sure)) return; pagesRef.current.forEach((p) => URL.revokeObjectURL(p.url)); onClose(); };
  const finish = () => onDone(pages.map((p, i) => new File([p.out], `page-${String(i + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" })));

  const status = pages.length >= MAX ? t.max : justShot && phase !== "lock" ? t.next : t[phase];
  const cur = pages[sel];
  const ui = (
    <div className="scn" role="dialog" aria-modal="true" aria-label="Scan pages">
      {/* camera */}
      <div className={`scn-cam${view === "camera" ? "" : " off"}`}>
        {cam !== "off" ? <>
          <div className="scn-top">
            <button type="button" className="scn-ic" onClick={close} aria-label={t.close}>{I.x}</button>
            <div className="scn-tops">
              {torch !== null && <button type="button" className={`scn-ic${torch ? " on" : ""}`} onClick={() => setTorchOn(!torch)} aria-pressed={!!torch} aria-label={t.flash}>{I.bolt}</button>}
              <button type="button" className={`scn-auto${auto ? " on" : ""}`} onClick={() => setAuto((a) => !a)} aria-pressed={auto}>{I.spark}{t.auto}</button>
              {/* the phone's own camera app: its full-quality photo, then straightened and cleaned here like any page */}
              <label className="scn-auto scn-native">{t.phoneCam}<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { fromFiles(e.target.files); e.target.value = ""; }} /></label>
            </div>
          </div>
          <div className="scn-card" ref={card}>
            <video ref={video} playsInline muted autoPlay className="scn-video" />
            <svg ref={svg} className={`scn-outline ${phase}`} aria-hidden><polygon ref={poly} /></svg>
            <div ref={tick} className={`scn-tick${phase === "lock" ? " on" : ""}`} aria-hidden>{I.check}</div>
            <p className={`scn-status ${phase}`} aria-live="polite"><span className="scn-dot" />{status}</p>
          </div>
          <div className="scn-bar">
            <button type="button" ref={slot} className="scn-slot" onClick={() => (pages.length ? (setSel(pages.length - 1), setView("review")) : fileIn.current?.click())} aria-label={pages.length ? t.pages(pages.length) : t.gallery}>
              {pages.length ? <><img key={pages[pages.length - 1].id} src={pages[pages.length - 1].url} alt="" /><b>{pages.length}</b></> : I.gallery}
            </button>
            <button type="button" className={`scn-shutter${phase === "lock" ? " lock" : ""}`} disabled={cam !== "on" || pages.length >= MAX} onClick={() => void shoot()} aria-label={t.shot}><i /></button>
            <button type="button" className="scn-next" disabled={!pages.length || busy > 0} onClick={() => { setSel(Math.max(0, pages.length - 1)); setView("review"); }} aria-label={t.done(pages.length)}>
              {busy > 0 && pages.length ? <span className="scn-spin" /> : I.arrow}
            </button>
          </div>
        </> : (
          <div className="scn-nocam">
            <button type="button" className="scn-ic" onClick={close} aria-label={t.close}>{I.x}</button>
            <h2>{t.noCam}</h2><p>{t.noCamS}</p>
            <label className="scn-btn">{t.take}<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { fromFiles(e.target.files); e.target.value = ""; }} /></label>
            <label className="scn-btn ghost">{t.choose}<input type="file" accept="image/*" multiple hidden onChange={(e) => { fromFiles(e.target.files); e.target.value = ""; }} /></label>
          </div>
        )}
        <input ref={fileIn} type="file" accept="image/*" multiple hidden onChange={(e) => { fromFiles(e.target.files); e.target.value = ""; }} />
      </div>

      {/* review */}
      {view === "review" && cur && (
        <div className="scn-rev">
          <div className="scn-rtop">
            <button type="button" className="scn-ic" onClick={() => setView("camera")} aria-label={t.add}>{I.back}</button>
            <b>{sel + 1} / {pages.length}</b>
            <span className="scn-ic ghost">{busy > 0 && <span className="scn-spin" />}</span>
          </div>
          <Pager pages={pages} sel={sel} onSel={setSel} />
          <div className="scn-looks" role="radiogroup">
            {(["auto", "gray", "bw", "original"] as Look[]).map((l) => <button key={l} type="button" role="radio" aria-checked={cur.look === l} className={cur.look === l ? "on" : ""} onClick={() => { setLook(l); if (cur.look !== l) void redo(sel, { look: l }); }}>{t.looks[l]}</button>)}
          </div>
          <div className="scn-tools">
            <button type="button" onClick={() => setView("crop")}>{I.crop}<span>{t.crop}</span></button>
            <button type="button" onClick={() => void redo(sel, { rot: cur.rot + 1 })}>{I.rot}<span>{t.rot}</span></button>
            <button type="button" onClick={() => del(sel)}>{I.bin}<span>{t.del}</span></button>
          </div>
          <div className="scn-strip">
            {pages.map((p, i) => <button key={p.id} type="button" className={i === sel ? "on" : ""} onClick={() => setSel(i)} aria-label={`${i + 1}`}><img src={p.url} alt="" /><span>{i + 1}</span></button>)}
            {pages.length < MAX && <button type="button" className="scn-addp" onClick={() => setView("camera")} aria-label={t.add}>{I.plus}</button>}
          </div>
          <div className="scn-acts">
            <button type="button" className="scn-btn ghost" onClick={close}>{t.discard}</button>
            <button type="button" className="scn-btn" disabled={busy > 0} onClick={finish}>{busy > 0 ? t.working : t.done(pages.length)}</button>
          </div>
        </div>
      )}

      {view === "crop" && cur && <Crop page={cur} t={t} onCancel={() => setView("review")} onSave={(q, rot) => { setView("review"); void redo(sel, { quad: q, rot }); }} />}
    </div>
  );
  return createPortal(ui, document.body);
}

/** The pages side by side; swipe between them. */
function Pager({ pages, sel, onSel }: { pages: Page[]; sel: number; onSel: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null); const from = useRef(-1);
  useEffect(() => { // follow taps on the strip
    const b = box.current; if (!b) return; const x = sel * b.clientWidth;
    if (Math.abs(b.scrollLeft - x) > 4) { from.current = sel; b.scrollTo({ left: x, behavior: "smooth" }); }
  }, [sel]);
  return (
    <div className="scn-pager" ref={box} onScroll={(e) => {
      const b = e.currentTarget; const i = Math.round(b.scrollLeft / Math.max(1, b.clientWidth));
      if (from.current >= 0) { if (i === from.current) from.current = -1; return; }
      if (i !== sel && i >= 0 && i < pages.length) onSel(i);
    }}>
      {pages.map((p) => <div key={p.id} className="scn-pg"><img src={p.url} alt="" /></div>)}
    </div>
  );
}

/** Drag the corners onto the page's edges, with a magnifier under the finger. */
function Crop({ page, t, onCancel, onSave }: { page: Page; t: Tx; onCancel: () => void; onSave: (q: Q4, rot: number) => void }) {
  const [q, setQ] = useState<Q4>(page.quad.map((p) => ({ ...p })) as Q4); const [rot, setRot] = useState(page.rot);
  const [url, setUrl] = useState(""); const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(page.raw); setUrl(u); const im = new Image(); im.onload = () => setSize({ w: im.naturalWidth, h: im.naturalHeight }); im.src = u;
    return () => URL.revokeObjectURL(u);
  }, [page.raw]);
  const box = useRef<HTMLDivElement>(null); const [drag, setDrag] = useState(-1);
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    if (!size) return;
    const fit = () => { const b = box.current; if (!b) return; const W = b.clientWidth - 32, H = b.clientHeight - 32, s = Math.min(W / size.w, H / size.h); const w = size.w * s, h = size.h * s; setRect({ x: (b.clientWidth - w) / 2, y: (b.clientHeight - h) / 2, w, h }); };
    fit(); addEventListener("resize", fit); return () => removeEventListener("resize", fit);
  }, [size]);
  const at = (e: React.PointerEvent) => { const b = box.current!.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - b.left - rect!.x) / rect!.w)), y: Math.min(1, Math.max(0, (e.clientY - b.top - rect!.y) / rect!.h)) }; };
  const auto = async () => {
    const img = await blobImg(page.raw, 320); const f = await job<Found | null>({ op: "detect", img }, [img.data.buffer]); if (f) setQ(f.quad);
  };
  const Z = 2.6, LO = 104; const p = drag >= 0 && rect ? q[drag] : null;
  return (
    <div className="scn-crop">
      <div className="scn-cbox" ref={box}
        onPointerMove={(e) => { if (drag < 0 || !rect) return; const pt = at(e); setQ((o) => o.map((x, i) => (i === drag ? pt : x)) as Q4); }}
        onPointerUp={() => setDrag(-1)} onPointerCancel={() => setDrag(-1)}>
        {rect && <>
          <img src={url} alt="" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} />
          <svg className="scn-csvg" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} viewBox={`0 0 ${rect.w} ${rect.h}`} aria-hidden>
            <path className="dim" fillRule="evenodd" d={`M0 0H${rect.w}V${rect.h}H0Z M${q.map((p) => `${p.x * rect.w} ${p.y * rect.h}`).join(" L")}Z`} />
            <polygon points={q.map((p) => `${p.x * rect.w},${p.y * rect.h}`).join(" ")} />
          </svg>
          {q.map((pt, i) => <span key={i} className={`scn-handle${drag === i ? " on" : ""}`} style={{ left: rect.x + pt.x * rect.w, top: rect.y + pt.y * rect.h }}
            onPointerDown={(e) => { setDrag(i); box.current?.setPointerCapture?.(e.pointerId); e.preventDefault(); }} />)}
          {p && <div className="scn-loupe" style={{ left: rect.x + p.x * rect.w - LO / 2, top: rect.y + p.y * rect.h - LO - 34,
            backgroundImage: `url(${url})`, backgroundSize: `${rect.w * Z}px ${rect.h * Z}px`, backgroundPosition: `${LO / 2 - p.x * rect.w * Z}px ${LO / 2 - p.y * rect.h * Z}px` }} aria-hidden />}
        </>}
      </div>
      <div className="scn-cchips">
        <button type="button" onClick={() => setQ(FULL.map((x) => ({ ...x })) as Q4)}>{I.full}{t.whole}</button>
        <button type="button" onClick={() => void auto()}>{I.spark}{t.detect}</button>
        <button type="button" onClick={() => setRot((r) => r + 1)}>{I.rot}{t.rot}{rot % 4 ? <small>{(rot % 4) * 90}°</small> : null}</button>
      </div>
      <div className="scn-acts">
        <button type="button" className="scn-btn ghost" onClick={onCancel}>{t.cancel}</button>
        <button type="button" className="scn-btn" onClick={() => onSave(q, rot)}>{t.save}</button>
      </div>
    </div>
  );
}

// ---- small helpers
const maxMove = (a: Q4, b: Q4) => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)));
// A full-resolution still from the camera (ImageCapture.takePhoto), or null where the browser can't (then the
// preview frame is used). Never throws, and gives up after 4 s so a stuck camera can't hang the scanner.
type IC = { takePhoto: (o?: { imageWidth?: number; imageHeight?: number }) => Promise<Blob>; getPhotoCapabilities?: () => Promise<{ imageWidth?: { max?: number }; imageHeight?: { max?: number } }> };
async function takeStill(s: MediaStream | null): Promise<{ blob: Blob; bmp: ImageBitmap } | null> {
  const tr = s?.getVideoTracks()[0]; const Cap = (globalThis as unknown as { ImageCapture?: new (t: MediaStreamTrack) => IC }).ImageCapture;
  if (!tr || !Cap) return null;
  try {
    const ic = new Cap(tr);
    const caps = await ic.getPhotoCapabilities?.().catch(() => undefined);
    const w = caps?.imageWidth?.max, h = caps?.imageHeight?.max;
    const blob = await Promise.race([ic.takePhoto(w && h ? { imageWidth: w, imageHeight: h } : undefined), new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
    if (!blob || blob.size < 20_000) return null;
    const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" } as ImageBitmapOptions);
    return { blob, bmp };
  } catch { return null; }
}
function fitCanvas(src: CanvasImageSource, w0: number, h0: number, max: number) {
  const s = Math.min(1, max / Math.max(w0, h0)); const c = document.createElement("canvas"); c.width = Math.round(w0 * s); c.height = Math.round(h0 * s);
  c.getContext("2d", { willReadFrequently: true })!.drawImage(src, 0, 0, c.width, c.height); return c;
}
function toBlob(img: Img, q: number): Promise<Blob> {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", q));
}
async function blobImg(b: Blob, max = 4000): Promise<Img> {
  const bmp = await createImageBitmap(b); const c = fitCanvas(bmp, bmp.width, bmp.height, max); bmp.close?.();
  return { data: c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height };
}

const sv = (d: React.ReactNode, w = 22) => <svg viewBox="0 0 24 24" width={w} height={w} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const I = {
  x: sv(<path d="M6 6l12 12M18 6 6 18" />),
  back: sv(<path d="M15 5l-7 7 7 7" />),
  arrow: sv(<path d="M5 12h14M13 6l6 6-6 6" />, 24),
  bolt: sv(<path d="M13 2 4 14h7l-1 8 9-12h-7z" />, 20),
  spark: sv(<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />, 16),
  check: sv(<path d="M5 12.5l4.5 4.5L19 7.5" />, 28),
  gallery: sv(<><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="M21 16l-5-5-8 9" /></>, 24),
  crop: sv(<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14" />),
  rot: sv(<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />),
  bin: sv(<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />),
  plus: sv(<path d="M12 5v14M5 12h14" />),
  full: sv(<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />, 16),
};
