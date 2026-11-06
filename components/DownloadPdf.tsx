"use client";
// One-tap "Download PDF" for retyped papers (no stored file): the paper on screen is drawn into a real
// A4 PDF in the browser and saved straight away — no print dialog. Hindi/Devanagari comes out right
// because the browser itself draws the text.
import { useEffect, useRef, useState } from "react";
import { ensureHuman } from "./Turnstile";

const A4W = 794; // px at 96 dpi
const A4H = Math.round(A4W * 297 / 210);

// Cut pages at a blank row so a line of text is never sliced in half.
function cutRow(ctx: CanvasRenderingContext2D, w: number, target: number, scale: number) {
  const look = Math.round(160 * scale);
  for (let y = target; y > target - look && y > 0; y--) {
    const row = ctx.getImageData(0, y, w, 1).data; let blank = true;
    for (let i = 0; i < row.length; i += 16) { if (row[i] < 235 || row[i + 1] < 235 || row[i + 2] < 235) { blank = false; break; } }
    if (blank) return y;
  }
  return target;
}

export default function DownloadPdf({ id, name, label, auto = false }: { id: string; name: string; label: React.ReactNode; auto?: boolean }) {
  const [busy, setBusy] = useState(false); const ran = useRef(false);
  const run = async () => {
    if (busy) return; const src = document.querySelector<HTMLElement>(".pdoc"); if (!src) { window.print(); return; }
    setBusy(true);
    const box = document.createElement("div");
    box.style.cssText = `position:fixed;left:-20000px;top:0;width:${A4W}px;background:#fff;z-index:-1`;
    const clone = src.cloneNode(true) as HTMLElement; clone.style.width = `${A4W}px`; clone.style.maxWidth = "none"; clone.style.margin = "0"; clone.style.boxShadow = "none"; clone.style.border = "0";
    box.appendChild(clone); document.body.appendChild(box);
    try {
      await document.fonts.ready;
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
      // phones refuse canvases over ~16M pixels or 32k px tall: long papers get a slightly lower resolution instead of failing
      const tall = Math.max(clone.scrollHeight, 1);
      const scale = Math.max(1, Math.min(2, Math.sqrt(15e6 / (A4W * tall)), 32000 / tall));
      const canvas = await html2canvas(clone, { scale, backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: A4W });
      const ctx = canvas.getContext("2d")!; const pageH = A4H * scale;
      const pdf = new jsPDF({ orientation: "p", unit: "pt", format: "a4", compress: true });
      const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
      let y = 0, first = true;
      while (y < canvas.height - 4) {
        const end = y + pageH >= canvas.height ? canvas.height : cutRow(ctx, canvas.width, y + pageH, scale);
        const h = Math.max(1, end - y);
        const part = document.createElement("canvas"); part.width = canvas.width; part.height = h;
        const pc = part.getContext("2d")!; pc.fillStyle = "#fff"; pc.fillRect(0, 0, part.width, h); pc.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        if (!first) pdf.addPage(); first = false;
        pdf.addImage(part.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, pw, (h / canvas.width) * pw);
        y = end;
      }
      void ph;
      pdf.save(`${name}.pdf`);
      ensureHuman().then(() => fetch(`/api/download/${id}?count=1`, { cache: "no-store" })).catch(() => {}); // download counter
    } catch {
      window.print(); // very old browser: fall back to the system "Save as PDF"
    } finally { box.remove(); setBusy(false); }
  };
  useEffect(() => { if (auto && !ran.current) { ran.current = true; setTimeout(run, 500); } }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
  return <button type="button" className="btn dl" onClick={run} disabled={busy} aria-busy={busy}>{busy ? "Preparing PDF…" : label}</button>;
}
