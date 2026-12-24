"use client";
// One-tap "Download PDF" for retyped papers (no stored file): the paper on screen is drawn into a real
// A4 PDF in the browser and saved straight away — no print dialog. Hindi/Devanagari comes out right
// because the browser itself draws the text.
import { useEffect, useRef, useState } from "react";
import { ensureHuman } from "./Turnstile";
import { A4W, drawPdf } from "./pdfDraw";
import { mayDownload } from "./DownloadGate";

export default function DownloadPdf({ id, name, label, auto = false }: { id: string; name: string; label: React.ReactNode; auto?: boolean }) {
  const [busy, setBusy] = useState(false); const ran = useRef(false);
  const run = async () => {
    if (busy) return; const src = document.querySelector<HTMLElement>(".pdoc"); if (!src) { window.print(); return; }
    setBusy(true);
    if ((await mayDownload(id)) === null) { setBusy(false); return; } // not signed in, or none of today's left: the sheet opens
    const box = document.createElement("div");
    box.style.cssText = `position:fixed;left:-20000px;top:0;width:${A4W}px;background:#fff;z-index:-1`;
    const clone = src.cloneNode(true) as HTMLElement; clone.style.width = `${A4W}px`; clone.style.maxWidth = "none"; clone.style.margin = "0"; clone.style.boxShadow = "none"; clone.style.border = "0";
    box.appendChild(clone); document.body.appendChild(box);
    try {
      await document.fonts.ready;
      await drawPdf(clone, name);
      dispatchEvent(new Event("rw:downloaded")); // "was this the right paper?" (PaperFeedback)
      ensureHuman().then(() => fetch(`/api/download/${id}?count=1`, { cache: "no-store" })).catch(() => {}); // download counter
    } catch {
      window.print(); // very old browser: fall back to the system "Save as PDF"
    } finally { box.remove(); setBusy(false); }
  };
  useEffect(() => { if (auto && !ran.current) { ran.current = true; setTimeout(run, 500); } }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
  return <button type="button" className="btn dl" onClick={run} disabled={busy} aria-busy={busy}>{busy ? "Preparing PDF…" : label}</button>;
}
