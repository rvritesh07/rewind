"use client";
// Scan a paper with the phone's camera, page after page — like a scanner app: the page's edges are found live,
// it can shoot on its own when the page is steady, and every page comes out straightened and cleaned.
// Ends with the pages as JPEG files, handed to the uploader.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { detectQuad, enhance, fullQuad, near, rotate, warp, type Look, type Quad } from "@/lib/scan/doc";
import "./scanner.css";

const MAX = 16;
type Page = { id: string; raw: HTMLCanvasElement; quad: Quad; flat: HTMLCanvasElement; rot: number; out: HTMLCanvasElement; thumb: string }; // flat = straightened, before the look
type View = "camera" | "review" | "crop";
const uid = () => Math.random().toString(36).slice(2);

const T = {
  en: { find: "Point at the paper", hold: "Hold steady", got: "Got it", close: "Close", auto: "Auto", flash: "Flash", done: "Done", pages: (n: number) => `${n} page${n === 1 ? "" : "s"}`,
    use: (n: number) => `Use ${n} page${n === 1 ? "" : "s"}`, add: "Add page", crop: "Crop", rot: "Rotate", del: "Delete", earlier: "Earlier", later: "Later",
    clean: "Clean", color: "Color", bw: "B&W", reset: "Full photo", detect: "Auto-detect", max: `${MAX} pages max`, noCam: "Camera isn't available here", noCamS: "Take photos page by page — each one is straightened and cleaned.",
    take: "Take a photo", choose: "Choose photos", discard: "Discard the scanned pages?" },
  hi: { find: "पेपर की ओर कैमरा रखें", hold: "स्थिर रखें", got: "हो गया", close: "बंद करें", auto: "ऑटो", flash: "फ़्लैश", done: "हो गया", pages: (n: number) => `${n} पेज`,
    use: (n: number) => `${n} पेज इस्तेमाल करें`, add: "पेज जोड़ें", crop: "क्रॉप", rot: "घुमाएँ", del: "हटाएँ", earlier: "पहले", later: "बाद में",
    clean: "साफ़", color: "रंगीन", bw: "B&W", reset: "पूरी फ़ोटो", detect: "ऑटो", max: `ज़्यादा से ज़्यादा ${MAX} पेज`, noCam: "यहाँ कैमरा उपलब्ध नहीं है", noCamS: "पेज-दर-पेज फ़ोटो लें — हर फ़ोटो सीधी और साफ़ हो जाएगी।",
    take: "फ़ोटो लें", choose: "फ़ोटो चुनें", discard: "स्कैन किए पेज हटा दें?" },
};

export default function Scanner({ lang = "en", onDone, onClose }: { lang?: string; onDone: (files: File[]) => void; onClose: () => void }) {
  const t = lang === "hi" ? T.hi : T.en;
  const [view, setView] = useState<View>("camera");
  const [pages, setPages] = useState<Page[]>([]); const [sel, setSel] = useState(0);
  const [look, setLook] = useState<Look>("clean");
  const [cam, setCam] = useState<"starting" | "on" | "off">("starting");
  const [quad, setQuad] = useState<Quad | null>(null); const [steady, setSteady] = useState(0); // 0..1 progress to auto-shot
  const [auto, setAuto] = useState(true); const [torch, setTorch] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false); const [flash, setFlash] = useState(0);
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null);
  const armed = useRef(true); const last = useRef<Quad | null>(null); const since = useRef(0);
  const pagesRef = useRef(pages); pagesRef.current = pages;

  // ---- camera
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
        if (!live) { s.getTracks().forEach((x) => x.stop()); return; }
        stream.current = s; const v = video.current!; v.srcObject = s; await v.play().catch(() => {});
        const caps = (s.getVideoTracks()[0]?.getCapabilities?.() || {}) as { torch?: boolean };
        setTorch(caps.torch ? false : null); setCam("on");
      } catch { if (live) setCam("off"); }
    })();
    const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { live = false; stream.current?.getTracks().forEach((x) => x.stop()); document.body.style.overflow = o; };
  }, []);
  useEffect(() => { // pause the camera while reviewing (battery), resume on return
    const tr = stream.current?.getVideoTracks()[0]; if (tr) tr.enabled = view === "camera";
    if (view === "camera" && video.current?.paused) video.current.play().catch(() => {});
  }, [view]);

  const setTorchOn = async (on: boolean) => {
    const tr = stream.current?.getVideoTracks()[0]; if (!tr) return;
    try { await tr.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }); setTorch(on); } catch { setTorch(null); }
  };

  // ---- a page from a full-size image: find its corners, straighten, clean
  const addPage = useCallback((img: HTMLCanvasElement, q: Quad | null) => {
    const quadUse = q || detectQuad(img, img.width, img.height) || fullQuad();
    const flat = warp(img, quadUse); const out = enhance(flat, look);
    const p: Page = { id: uid(), raw: img, quad: quadUse, flat, rot: 0, out, thumb: thumbOf(out) };
    setPages((ps) => (ps.length >= MAX ? ps : [...ps, p])); setSel(pagesRef.current.length);
  }, [look]);

  const shoot = useCallback(async () => {
    const v = video.current; if (!v || busy || pagesRef.current.length >= MAX || !v.videoWidth) return;
    setBusy(true); setFlash((f) => f + 1); try { navigator.vibrate?.(18); } catch { /* no vibration */ }
    try {
      // the sharpest picture the camera gives (full photo where supported, else the video frame)
      let img: HTMLCanvasElement;
      const tr = stream.current?.getVideoTracks()[0]; const IC = (window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => { takePhoto: () => Promise<Blob> } }).ImageCapture;
      try {
        if (!IC || !tr) throw 0;
        const blob = await new IC(tr).takePhoto(); const bmp = await createImageBitmap(blob); img = toCanvas(bmp, 2600); bmp.close?.();
      } catch { img = toCanvas(v, 2600); }
      const q = quad && near(quad, last.current, 0.06) ? quad : null; // the live outline, when it's current
      await new Promise((r) => setTimeout(r, 0));
      addPage(img, q);
      armed.current = false; since.current = 0; setSteady(0);
    } finally { setBusy(false); }
  }, [busy, quad, addPage]);

  // live edge finding, a few times a second
  useEffect(() => {
    if (view !== "camera" || cam !== "on") return;
    let stop = false;
    const tick = () => {
      if (stop) return; const v = video.current;
      if (v && v.videoWidth && !busy) {
        const q = detectQuad(v, v.videoWidth, v.videoHeight);
        const same = near(q, last.current);
        if (!q) { since.current = 0; armed.current = true; } // page taken away: ready for the next one
        else if (!same && last.current && !near(q, last.current, 0.08)) armed.current = true; // a different page
        since.current = q && same ? since.current + 1 : 0;
        last.current = q; setQuad(q);
        const need = 5; // ~1.2 s of a steady page
        setSteady(auto && armed.current && q ? Math.min(1, since.current / need) : 0);
        if (auto && armed.current && q && since.current >= need && pagesRef.current.length < MAX) { void shoot(); }
      }
      setTimeout(tick, 240);
    };
    tick(); return () => { stop = true; };
  }, [view, cam, auto, busy, shoot]);

  // re-apply the look to every page when it changes
  useEffect(() => {
    setPages((ps) => ps.map((p) => { const out = enhance(rotate(p.flat, p.rot), look); return { ...p, out, thumb: thumbOf(out) }; }));
  }, [look]);

  const fromFiles = async (list: FileList | null) => {
    if (!list) return; setBusy(true);
    for (const f of Array.from(list).slice(0, MAX - pagesRef.current.length)) {
      const bmp = await createImageBitmap(f, { imageOrientation: "from-image" } as ImageBitmapOptions); const img = toCanvas(bmp, 2600); bmp.close?.();
      addPage(img, null); await new Promise((r) => setTimeout(r, 0));
    }
    setBusy(false); setView("review");
  };

  const update = (i: number, ch: Partial<Page>) => setPages((ps) => ps.map((p, k) => {
    if (k !== i) return p; const n = { ...p, ...ch }; if (ch.quad) n.flat = warp(n.raw, n.quad);
    const out = enhance(rotate(n.flat, n.rot), look); return { ...n, out, thumb: thumbOf(out) };
  }));
  const move = (i: number, d: number) => setPages((ps) => { const j = i + d; if (j < 0 || j >= ps.length) return ps; const c = [...ps]; [c[i], c[j]] = [c[j], c[i]]; setSel(j); return c; });
  const del = (i: number) => setPages((ps) => { const c = ps.filter((_, k) => k !== i); setSel(Math.max(0, Math.min(i, c.length - 1))); if (!c.length) setView("camera"); return c; });
  const close = () => { if (pages.length && !window.confirm(t.discard)) return; onClose(); };
  const finish = async () => {
    setBusy(true);
    const files = await Promise.all(pages.map(async (p, i) => {
      const c = fit(p.out, 1800); const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", look === "color" ? 0.86 : 0.82));
      return new File([blob], `page-${String(i + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" });
    }));
    setBusy(false); onDone(files);
  };

  const cur = pages[sel];
  const ui = (
    <div className="scn" role="dialog" aria-modal="true" aria-label="Scan pages">
      {/* camera */}
      <div className={`scn-cam${view === "camera" ? "" : " off"}`}>
        {cam !== "off" ? <>
          <video ref={video} playsInline muted autoPlay className="scn-video" />
          <Outline video={video} quad={quad} steady={steady} />
          {flash > 0 && <span key={flash} className="scn-flash" aria-hidden />}
          <div className="scn-top">
            <button type="button" className="scn-ic" onClick={close} aria-label={t.close}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
            <div className="scn-pills">
              <button type="button" className={`scn-pill${auto ? " on" : ""}`} onClick={() => setAuto((a) => !a)} aria-pressed={auto}>{t.auto}</button>
              {torch !== null && <button type="button" className={`scn-pill${torch ? " on" : ""}`} onClick={() => setTorchOn(!torch)} aria-pressed={!!torch} aria-label={t.flash}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg></button>}
            </div>
          </div>
          {(() => { const h = pages.length >= MAX ? t.max : !quad ? t.find : steady > 0 ? t.hold : ""; return h ? <p className="scn-hint" aria-live="polite">{h}</p> : null; })()}
          <div className="scn-bar">
            <button type="button" className="scn-stack" disabled={!pages.length} onClick={() => { setSel(pages.length - 1); setView("review"); }} aria-label={t.pages(pages.length)}>
              {pages.length ? <><img src={pages[pages.length - 1].thumb} alt="" /><b>{pages.length}</b></> : null}
            </button>
            <button type="button" className="scn-shutter" disabled={busy || cam !== "on" || pages.length >= MAX} onClick={shoot} aria-label="Capture">
              <svg viewBox="0 0 80 80" aria-hidden><circle cx="40" cy="40" r="36" className="ring" /><circle cx="40" cy="40" r="36" className="prog" style={{ strokeDashoffset: 226 * (1 - steady) }} /><circle cx="40" cy="40" r="28" className="dot" /></svg>
            </button>
            <button type="button" className="scn-done" disabled={!pages.length} onClick={() => { setSel(Math.max(0, pages.length - 1)); setView("review"); }}>{pages.length ? t.done : ""}</button>
          </div>
        </> : (
          <div className="scn-nocam">
            <button type="button" className="scn-ic dark" onClick={close} aria-label={t.close}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
            <h2>{t.noCam}</h2><p>{t.noCamS}</p>
            <label className="scn-btn">{t.take}<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { fromFiles(e.target.files); e.target.value = ""; }} /></label>
            <label className="scn-btn ghost">{t.choose}<input type="file" accept="image/*" multiple hidden onChange={(e) => { fromFiles(e.target.files); e.target.value = ""; }} /></label>
          </div>
        )}
      </div>

      {/* review */}
      {view === "review" && cur && (
        <div className="scn-rev">
          <div className="scn-rtop">
            <button type="button" className="scn-ic dark" onClick={() => setView("camera")} aria-label={t.add}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg></button>
            <b>{sel + 1} / {pages.length}</b>
            <button type="button" className="scn-use" disabled={busy} onClick={finish}>{busy ? "…" : t.use(pages.length)}</button>
          </div>
          <div className="scn-stage"><img src={cur.out.toDataURL("image/jpeg", 0.8)} alt="" /></div>
          <div className="scn-looks" role="radiogroup">
            {(["clean", "color", "bw"] as Look[]).map((l) => <button key={l} type="button" role="radio" aria-checked={look === l} className={look === l ? "on" : ""} onClick={() => setLook(l)}>{t[l]}</button>)}
          </div>
          <div className="scn-tools">
            <Tool label={t.crop} onClick={() => setView("crop")} d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14" />
            <Tool label={t.rot} onClick={() => update(sel, { rot: cur.rot + 1 })} d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />
            <Tool label={t.earlier} onClick={() => move(sel, -1)} disabled={sel === 0} d="M15 5l-7 7 7 7" />
            <Tool label={t.later} onClick={() => move(sel, 1)} disabled={sel === pages.length - 1} d="M9 5l7 7-7 7" />
            <Tool label={t.del} onClick={() => del(sel)} d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" danger />
          </div>
          <div className="scn-strip">
            {pages.map((p, i) => <button key={p.id} type="button" className={i === sel ? "on" : ""} onClick={() => setSel(i)} aria-label={`${i + 1}`}><img src={p.thumb} alt="" /><span>{i + 1}</span></button>)}
            {pages.length < MAX && <button type="button" className="scn-addp" onClick={() => setView("camera")} aria-label={t.add}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></button>}
          </div>
        </div>
      )}

      {/* adjust the corners */}
      {view === "crop" && cur && <Crop page={cur} t={t} onCancel={() => setView("review")} onSave={(q) => { update(sel, { quad: q }); setView("review"); }} />}
    </div>
  );
  return createPortal(ui, document.body);
}

function Tool({ label, d, onClick, disabled, danger }: { label: string; d: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return <button type="button" className={`scn-tool${danger ? " danger" : ""}`} onClick={onClick} disabled={disabled}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg><span>{label}</span></button>;
}

/** The live outline over the camera (the video fills the screen, cropped like object-fit: cover). */
function Outline({ video, quad, steady }: { video: React.RefObject<HTMLVideoElement>; quad: Quad | null; steady: number }) {
  const v = video.current; if (!v || !v.videoWidth || !quad) return null;
  const W = v.clientWidth, H = v.clientHeight, s = Math.max(W / v.videoWidth, H / v.videoHeight);
  const ox = (W - v.videoWidth * s) / 2, oy = (H - v.videoHeight * s) / 2;
  const pts = quad.map((p) => `${ox + p.x * v.videoWidth * s},${oy + p.y * v.videoHeight * s}`).join(" ");
  return <svg className={`scn-outline${steady > 0 ? " steady" : ""}`} viewBox={`0 0 ${W} ${H}`} aria-hidden><polygon points={pts} /></svg>;
}

/** Drag the four corners onto the page's edges. */
function Crop({ page, t, onCancel, onSave }: { page: Page; t: typeof T.en; onCancel: () => void; onSave: (q: Quad) => void }) {
  const [q, setQ] = useState<Quad>(page.quad.map((p) => ({ ...p })) as Quad);
  const box = useRef<HTMLDivElement>(null); const drag = useRef(-1);
  const url = useRef(page.raw.toDataURL("image/jpeg", 0.85)).current;
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    const fit = () => { const b = box.current; if (!b) return; const W = b.clientWidth, H = b.clientHeight, s = Math.min(W / page.raw.width, H / page.raw.height); const w = page.raw.width * s, h = page.raw.height * s; setRect({ x: (W - w) / 2, y: (H - h) / 2, w, h }); };
    fit(); addEventListener("resize", fit); return () => removeEventListener("resize", fit);
  }, [page.raw]);
  const at = (e: React.PointerEvent) => { const b = box.current!.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - b.left - rect!.x) / rect!.w)), y: Math.min(1, Math.max(0, (e.clientY - b.top - rect!.y) / rect!.h)) }; };
  return (
    <div className="scn-crop">
      <div className="scn-rtop"><button type="button" className="scn-ic dark" onClick={onCancel} aria-label="Back"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg></button>
        <b>{t.crop}</b><button type="button" className="scn-use" onClick={() => onSave(q)}>{t.done}</button></div>
      <div className="scn-cbox" ref={box}
        onPointerMove={(e) => { if (drag.current < 0 || !rect) return; const p = at(e); setQ((o) => o.map((x, i) => (i === drag.current ? p : x)) as Quad); }}
        onPointerUp={() => { drag.current = -1; }} onPointerCancel={() => { drag.current = -1; }}>
        {rect && <>
          <img src={url} alt="" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} />
          <svg className="scn-csvg" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
            <polygon points={q.map((p) => `${p.x},${p.y}`).join(" ")} vectorEffect="non-scaling-stroke" />
          </svg>
          {q.map((p, i) => <span key={i} className="scn-handle" style={{ left: rect.x + p.x * rect.w, top: rect.y + p.y * rect.h }}
            onPointerDown={(e) => { drag.current = i; (e.currentTarget.parentElement as HTMLElement).setPointerCapture?.(e.pointerId); e.preventDefault(); }} />)}
        </>}
      </div>
      <div className="scn-cacts">
        <button type="button" className="scn-chip" onClick={() => setQ(fullQuad())}>{t.reset}</button>
        <button type="button" className="scn-chip" onClick={() => { const d = detectQuad(page.raw, page.raw.width, page.raw.height); if (d) setQ(d); }}>{t.detect}</button>
      </div>
    </div>
  );
}

function toCanvas(src: CanvasImageSource & { width?: number; height?: number; videoWidth?: number; videoHeight?: number }, max: number) {
  const w0 = (src as HTMLVideoElement).videoWidth || (src as ImageBitmap).width, h0 = (src as HTMLVideoElement).videoHeight || (src as ImageBitmap).height;
  const s = Math.min(1, max / Math.max(w0, h0)); const c = document.createElement("canvas"); c.width = Math.round(w0 * s); c.height = Math.round(h0 * s);
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height); return c;
}
function fit(c: HTMLCanvasElement, max: number) { const s = Math.min(1, max / Math.max(c.width, c.height)); if (s === 1) return c; const o = document.createElement("canvas"); o.width = Math.round(c.width * s); o.height = Math.round(c.height * s); o.getContext("2d")!.drawImage(c, 0, 0, o.width, o.height); return o; }
function thumbOf(c: HTMLCanvasElement) { return fit(c, 240).toDataURL("image/jpeg", 0.7); }
