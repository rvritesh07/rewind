"use client";
// Scan a paper with the phone's camera, page after page. A small neural network follows the page's corners live (in a
// worker, so the view stays smooth) and light flows around the page it found; when the page is held still the outline locks and the picture takes itself. Every page comes
// out straightened, cleaned and sharpened for reading — one best version, no filters or manual cropping to fiddle with;
// a page can only be removed before it goes to the uploader.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Found, Q4 } from "@/lib/scan/detect-core";
import type { Img } from "@/lib/scan/image-core";
import type { PageOut } from "@/lib/scan/ops";
import { job, stopWorker } from "@/lib/scan/client";
import { paperLike, sigDiff } from "@/lib/scan/paper";
import "./scanner.css";

const MAX = 16;
type Page = { id: string; out: Blob; url: string };
type View = "camera" | "review";
// load: the corner model is on its way; far, cut: a page that is too small or runs off the view, so no picture by itself;
// wait: the page just taken is still in view
type Phase = "load" | "search" | "dark" | "far" | "cut" | "track" | "lock" | "wait";
const HOLD = 600; // ms a page stays outlined when a frame or two misses it
const uid = () => Math.random().toString(36).slice(2);
const FULL: Q4 = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

const T = {
  en: { load: "Getting ready", search: "Point at your paper", dark: "Too dark. Add some light", far: "Move closer", cut: "Fit the whole page", track: "Hold steady", lock: "Got it", wait: "Next page", next: "Next page", close: "Close", auto: "Auto", flash: "Flash", gallery: "Import photos",
    shot: "Take picture", pages: (n: number) => `${n} page${n === 1 ? "" : "s"}`, done: (n: number) => `Use ${n} page${n === 1 ? "" : "s"}`, discard: "Discard",
    sure: "Discard the scanned pages?", crop: "Crop", rot: "Rotate", del: "Delete", add: "Add page",
    cancel: "Cancel", save: "Done", whole: "No crop", detect: "Detect", max: `${MAX} pages max`, noCam: "Camera isn't available", noCamS: "Take a photo of each page instead — they'll be straightened and cleaned.",
    take: "Take a photo", choose: "Choose photos", working: "Working…" },
  hi: { load: "तैयार हो रहा है", search: "कैमरा पेपर पर रखें", dark: "अँधेरा है, रोशनी करें", far: "थोड़ा पास लाएँ", cut: "पूरा पेज दिखाएँ", track: "स्थिर रखें", lock: "हो गया", wait: "अगला पेज", next: "अगला पेज", close: "बंद करें", auto: "ऑटो", flash: "फ़्लैश", gallery: "फ़ोटो चुनें",
    shot: "फ़ोटो लें", pages: (n: number) => `${n} पेज`, done: (n: number) => `${n} पेज इस्तेमाल करें`, discard: "हटाएँ",
    sure: "स्कैन किए पेज हटा दें?", crop: "क्रॉप", rot: "घुमाएँ", del: "हटाएँ", add: "पेज जोड़ें",
    cancel: "रद्द करें", save: "हो गया", whole: "पूरी फ़ोटो", detect: "ढूँढें", max: `ज़्यादा से ज़्यादा ${MAX} पेज`, noCam: "कैमरा उपलब्ध नहीं है", noCamS: "हर पेज की फ़ोटो लें — वे सीधी और साफ़ हो जाएँगी।",
    take: "फ़ोटो लें", choose: "फ़ोटो चुनें", working: "हो रहा है…" },
};
type Tx = typeof T.en;

export default function Scanner({ lang = "en", onDone, onClose }: { lang?: string; onDone: (files: File[]) => void; onClose: () => void }) {
  const t = lang === "hi" ? T.hi : T.en;
  const [view, setView] = useState<View>("camera");
  const [pages, setPages] = useState<Page[]>([]); const [sel, setSel] = useState(0);
  const [cam, setCam] = useState<"starting" | "on" | "off">("starting");
  const [phase, setPhase] = useState<Phase>("load"); const [justShot, setJustShot] = useState(false);
  const [auto, setAuto] = useState(true); const [torch, setTorch] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(0);
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null);
  const card = useRef<HTMLDivElement>(null); const svg = useRef<SVGSVGElement>(null); const tick = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLButtonElement>(null); const fileIn = useRef<HTMLInputElement>(null);
  const pagesRef = useRef(pages); pagesRef.current = pages;
  // live tracking (refs: these change many times a second and never re-render)
  const target = useRef<Q4 | null>(null); const shown = useRef<Q4 | null>(null); const seen = useRef(0); const fade = useRef(0);
  const hist = useRef<{ at: number; q: Q4 }[]>([]); const lockAt = useRef(0); const armed = useRef(true); const shotQ = useRef<Q4 | null>(null); const lostAt = useRef(0);
  const sig = useRef<number[] | null>(null); const shotSig = useRef<number[] | null>(null); const coolUntil = useRef(0); // what the page in view looks like; the one just taken; a short rest after each picture
  const shooting = useRef(false); const autoRef = useRef(auto); autoRef.current = auto; const phaseRef = useRef<Phase>("load"); const noModel = useRef(0); // when the corner model last failed to load (tried again after 5 s)
  const go = (p: Phase) => { if (phaseRef.current !== p) { phaseRef.current = p; setPhase(p); } };

  // ---- camera
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 4096 }, height: { ideal: 3072 } }, audio: false });
        if (!live) { s.getTracks().forEach((x) => x.stop()); return; }
        stream.current = s; const v = video.current!; v.srcObject = s; await v.play().catch(() => {});
        const caps = (s.getVideoTracks()[0]?.getCapabilities?.() || {}) as { torch?: boolean };
        setTorch(caps.torch ? false : null); setCam("on");
      } catch { if (live) setCam("off"); }
    })();
    void corners(null, { data: new Uint8ClampedArray(4), width: 1, height: 1 }); // start loading the corner model while the camera opens
    const o = document.body.style.overflow; document.body.style.overflow = "hidden"; const root = document.documentElement; root.dataset.bar = "#0c0e13"; // the phone's status bar turns dark too
    return () => { live = false; stream.current?.getTracks().forEach((x) => x.stop()); document.body.style.overflow = o; delete root.dataset.bar; stopWorker(); };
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
  const makePage = useCallback(async (img: Img, quad: Q4 | null, guess = false) => {
    const r = await job<PageOut>({ op: "page", img, quad, guess, look: "auto", rot: 0 }, [img.data.buffer]);
    const out = await toBlob(r.out, 0.9);
    const p: Page = { id: uid(), out, url: URL.createObjectURL(out) };
    setPages((ps) => (ps.length >= MAX ? ps : [...ps, p]));
    return p;
  }, []);

  const shoot = useCallback(async () => {
    const v = video.current; if (!v || !v.videoWidth || shooting.current || pagesRef.current.length >= MAX) return;
    shooting.current = true; setBusy((b) => b + 1);
    try { navigator.vibrate?.(12); } catch { /* no vibration */ }
    const fresh = performance.now() - seen.current < HOLD ? target.current : null;
    // the preview frame: for the little "flying into the stack" picture, and kept if it's the sharper picture
    const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
    const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(v, 0, 0);
    fly(c, fresh);
    // A real photo where the camera can give one (Chrome on Android): video frames are small and soft. Not needed when
    // the video is already large. A hand that moved while the photo was taken blurs it, so the sharper of the two wins.
    let img: Img; let last = fresh; // where the live view last saw the page, on this picture
    const still = Math.max(c.width, c.height) >= 2400 ? null : await takeStill(stream.current);
    try {
      if (still) {
        // some phones hand the photo over sideways from the preview: turn it to match
        const pc = fitCanvas(still, 3000, (still.width > still.height) !== (c.width > c.height)); still.close?.();
        if (sharpness(pc) >= sharpness(c) * 0.7) {
          const same = Math.abs(pc.width / pc.height - c.width / c.height) < 0.03;
          if (!same) last = fresh && mapQuad(fresh, c.width / c.height, pc.width / pc.height); // the photo frames a little more than the preview
          img = { data: pc.getContext("2d")!.getImageData(0, 0, pc.width, pc.height).data, width: pc.width, height: pc.height };
        } else img = { data: x.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height };
      } else img = { data: x.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height };
    } catch { img = { data: x.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height }; }
    armed.current = false; shotQ.current = fresh; hist.current = []; lockAt.current = 0;
    shotSig.current = sig.current; coolUntil.current = performance.now() + 1500; // a moment to turn the page
    setJustShot(true); setTimeout(() => setJustShot(false), 1600);
    // the camera is free again at once; the page is straightened and cleaned in the background
    shooting.current = false;
    try {
      // the corners on the picture itself: the hand moved since the live view last looked
      const q = await corners(still ? null : c, img);
      await makePage(img, q || last, q === undefined);
    } finally { setBusy((b) => b - 1); }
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
    let stop = false; const small = document.createElement("canvas"); const sx = small.getContext("2d", { willReadFrequently: false })!; // false: the graphics chip shrinks the 12-megapixel frame, not the page's own thread
    sx.imageSmoothingQuality = "medium";
    const loop = async () => {
      while (!stop) {
        const v = video.current; const t0 = performance.now();
        if (v && v.videoWidth && !document.hidden) {
          const W = 256, H = Math.round((v.videoHeight / v.videoWidth) * W);
          if (small.width !== W || small.height !== H) { small.width = W; small.height = H; sx.imageSmoothingQuality = "medium"; }
          sx.drawImage(v, 0, 0, W, H); const d = sx.getImageData(0, 0, W, H); const keep = new Uint8ClampedArray(d.data); let f: Found | null = null; // the worker takes d
          const old = !!noModel.current && performance.now() - noModel.current < 5000;
          const frame = { op: old ? "detect" : "align", img: { data: d.data, width: W, height: H } } as const;
          try { f = await job<Found | null>(frame, [d.data.buffer]); } catch { noModel.current = performance.now(); }
          if (f) {
            const pl = paperLike({ data: keep, width: W, height: H }, f.quad); sig.current = pl.sig;
            if (old && !pl.ok) f = null; // the edge finder alone outlines desks and floors too: only a bright printed sheet counts
          }
          if (stop) return; react(f, isDark(keep));
        }
        await new Promise((r) => setTimeout(r, Math.max(16, 90 - (performance.now() - t0))));
      }
    };
    loop(); return () => { stop = true; };
  }, [view, cam]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto capture: a printed page held in the same place for about half a second is taken; after each picture there's a
// short rest, and the next one waits for a different page (what's printed changed, or the page left the view).
  // A hand-held phone always shakes a little, so "the same place" allows a few percent of the view; one missed
  // frame doesn't start the wait again. (A phone finds edges 3–5 times a second.)
  const react = (f: Found | null, dark: boolean) => {
    const now = performance.now();
    if (!f) {
      if (!lostAt.current) lostAt.current = now;
      if (now - lostAt.current > 500) armed.current = true; // page taken away: ready for the next
      if (now - lostAt.current > 300) { hist.current = []; lockAt.current = 0; }
      if (now - seen.current > HOLD) go(dark ? "dark" : "search");
      return;
    }
    lostAt.current = 0; target.current = f.quad; seen.current = now;
    if (shooting.current) return; // "Got it" stays up while the picture is taken
    // a different page: what's printed changed (moving the same page around doesn't count)
    if (!armed.current && shotSig.current && sig.current && sigDiff(sig.current, shotSig.current) > 0.07) armed.current = true;
    if (!armed.current && !shotQ.current) armed.current = true;
    hist.current.push({ at: now, q: f.quad }); hist.current = hist.current.filter((h, i, a) => now - h.at < 800 || i >= a.length - 3); // a slow phone: the last three
    const cut = f.quad.some((p) => p.x < -0.015 || p.y < -0.015 || p.x > 1.015 || p.y > 1.015), far = area(f.quad) < 0.12;
    // held still for about half a second, then "Got it" shows for a moment before the picture: calm, never a burst
    const still = hist.current.length >= 3 && now - hist.current[0].at >= 520 && hist.current.every((h) => maxMove(h.q, f.quad) < 0.03);
    if (still && !cut && !far && f.score >= 0.6 && armed.current && now >= coolUntil.current && autoRef.current && !shooting.current && pagesRef.current.length < MAX) {
      if (!lockAt.current) lockAt.current = now; go("lock");
      if (now - lockAt.current > 350) { lockAt.current = 0; void shoot(); }
    } else { lockAt.current = 0; go(!armed.current || now < coolUntil.current ? "wait" : cut ? "cut" : far ? "far" : "track"); }
  };

  // ---- the outline glides toward the latest detection, every display frame
  useEffect(() => {
    if (view !== "camera") return; let raf = 0, last = performance.now(); const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (now: number) => {
      const dt = Math.min(64, now - last); last = now;
      const want = target.current && now - seen.current < HOLD && !shooting.current ? 1 : 0;
      fade.current += (want - fade.current) * Math.min(1, dt / 120);
      if (target.current) {
        if (!shown.current || fade.current < 0.05) shown.current = target.current.map((p) => ({ ...p })) as Q4;
        const k = 1 - Math.pow(0.001, dt / 1000 * 2.2); // ~ quick ease, frame-rate independent
        shown.current = shown.current.map((p, i) => ({ x: p.x + (target.current![i].x - p.x) * k, y: p.y + (target.current![i].y - p.y) * k })) as Q4;
        const pts = toCard(shown.current);
        if (pts && svg.current) {
          const s = svg.current, at = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "); s.querySelectorAll("polygon").forEach((p) => p.setAttribute("points", at));
          const L = layout()!; s.setAttribute("viewBox", `0 0 ${L.cw} ${L.ch}`);
          const cx = pts.reduce((a, p) => a + p.x, 0) / 4, cy = pts.reduce((a, p) => a + p.y, 0) / 4;
          // the colours turn around the page's middle; a band of light drifts down the page, from its top edge to its bottom one
          const line = (g: Element, x1: number, y1: number, x2: number, y2: number) => { for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) g.setAttribute(k, v.toFixed(1)); };
          const [hue, band] = s.querySelectorAll("linearGradient"), r = Math.hypot(pts[0].x - cx, pts[0].y - cy), a = calm ? 0.8 : now / 900;
          line(hue, cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          const top = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }, dx = (pts[3].x + pts[2].x) / 2 - top.x, dy = (pts[3].y + pts[2].y) / 2 - top.y, k = calm ? -1 : ((now / 2400) % 1) * 1.7 - 0.5;
          line(band, top.x + dx * k, top.y + dy * k, top.x + dx * (k + 0.4), top.y + dy * (k + 0.4));
          if (tick.current) { tick.current.style.transform = `translate(${cx}px, ${cy}px)`; }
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
        const c = fitCanvas(bmp, 2600); bmp.close?.();
        const img = { data: c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height };
        const q = await corners(c, img); await makePage(img, q || null, q === undefined);
      }
      setSel(Math.max(0, pagesRef.current.length - 1)); setView("review");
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
            </div>
          </div>
          <div className="scn-card" ref={card}>
            <video ref={video} playsInline muted autoPlay className="scn-video" />
            <svg ref={svg} className="scn-outline" data-phase={phase} aria-hidden>
              <defs>
                <linearGradient id="scn-hue" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#FFD43B" /><stop offset=".35" stopColor="#FF6B5E" /><stop offset=".65" stopColor="#FFD43B" /><stop offset="1" stopColor="#3EC6FF" /></linearGradient>
                <linearGradient id="scn-band" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".6" stopColor="#FFE27A" stopOpacity=".32" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
              </defs>
              {/* a glow made of wide faint strokes: a real blur would be redrawn every frame, too slow for cheap phones */}
              {Array.from({ length: 11 }, (_, i) => <polygon key={i} className="glow" strokeWidth={56 - i * 5} />)}
              <polygon className="band" /><polygon className="edge" />
            </svg>
            <div ref={tick} className={`scn-tick${phase === "lock" ? " on" : ""}`} aria-hidden>{I.check}</div>
            <div className="scn-status" data-phase={phase} role="status"><span className="scn-dot" />{status}</div>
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
          <div className="scn-tools">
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


// ---- small helpers
const area = (q: Q4) => Math.abs(q.reduce((s, p, i) => s + p.x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * p.y, 0)) / 2;
const isDark = (d: Uint8ClampedArray) => { let lit = 0, n = 0; for (let i = 1; i < d.length; i += 64) { if (Math.max(d[i - 1], d[i]) > 60) lit++; n++; } return lit < n * 0.02; }; // nothing in view catches light (a dark desk still does)
const maxMove = (a: Q4, b: Q4) => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)));
// A full-resolution still from the camera (ImageCapture.takePhoto), or null where the browser can't (then the
// preview frame is used). Never throws, and gives up after 3 s so a stuck camera can't hang the scanner.
type IC = { takePhoto: (o?: { imageWidth?: number; imageHeight?: number }) => Promise<Blob>; getPhotoCapabilities?: () => Promise<{ imageWidth?: { max?: number }; imageHeight?: { max?: number } }> };
async function takeStill(s: MediaStream | null): Promise<ImageBitmap | null> {
  const tr = s?.getVideoTracks()[0]; const Cap = (globalThis as unknown as { ImageCapture?: new (t: MediaStreamTrack) => IC }).ImageCapture;
  if (!tr || !Cap) return null;
  try {
    const ic = new Cap(tr);
    const caps = await ic.getPhotoCapabilities?.().catch(() => undefined);
    const w = caps?.imageWidth?.max, h = caps?.imageHeight?.max;
    const blob = await Promise.race([ic.takePhoto(w && h ? { imageWidth: w, imageHeight: h } : undefined), new Promise<null>((r) => setTimeout(() => r(null), 3000))]);
    if (!blob || blob.size < 20_000) return null;
    return await createImageBitmap(blob, { imageOrientation: "from-image" } as ImageBitmapOptions);
  } catch { return null; }
}
/** The corner model's answer for a picture (from its canvas, or from its pixels): null when no page is there, undefined when the model can't load. */
async function corners(c: HTMLCanvasElement | null, img: Img): Promise<Q4 | null | undefined> {
  const s = document.createElement("canvas"); s.width = 256; s.height = 256; const x = s.getContext("2d", { willReadFrequently: true })!; x.imageSmoothingQuality = "high";
  if (c) x.drawImage(c, 0, 0, 256, 256);
  else { const t = document.createElement("canvas"); t.width = img.width; t.height = img.height; t.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0); x.drawImage(t, 0, 0, 256, 256); }
  const d = x.getImageData(0, 0, 256, 256);
  try { return (await job<Found | null>({ op: "align", img: { data: d.data, width: 256, height: 256 } }, [d.data.buffer]))?.quad ?? null; } catch { return undefined; }
}
/** A picture on a canvas no bigger than max on its long side; turn: a quarter turn clockwise. */
function fitCanvas(src: ImageBitmap, max: number, turn = false) {
  const s = Math.min(1, max / Math.max(src.width, src.height)); const w = Math.round(src.width * s), h = Math.round(src.height * s);
  const c = document.createElement("canvas"); c.width = turn ? h : w; c.height = turn ? w : h;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  if (turn) { x.translate(h, 0); x.rotate(Math.PI / 2); }
  x.drawImage(src, 0, 0, w, h); return c;
}
/** How crisp a picture is, compared at one size: the average brightness step between neighbours in its middle. */
function sharpness(src: HTMLCanvasElement) {
  const W = 480, H = Math.round((src.height / src.width) * W); const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(src, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data;
  let s = 0, n = 0;
  for (let y = Math.round(H * 0.2); y < H * 0.8; y++) for (let i = Math.round(W * 0.2); i < W * 0.8; i++) {
    const o = (y * W + i) * 4, l = d[o + 1], r = d[o + 5], b = d[o + W * 4 + 1]; s += Math.abs(l - r) + Math.abs(l - b); n++;
  }
  return s / Math.max(1, n);
}
/** The preview's corners on a photo that shows a little more around it (the preview is its middle). */
function mapQuad(q: Q4, av: number, ap: number): Q4 {
  return q.map((p) => ap > av ? { x: 0.5 + (p.x - 0.5) * (av / ap), y: p.y } : { x: p.x, y: 0.5 + (p.y - 0.5) * (ap / av) }) as Q4;
}
function toBlob(img: Img, q: number): Promise<Blob> {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", q));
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
  bin: sv(<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />),
  plus: sv(<path d="M12 5v14M5 12h14" />),
};
