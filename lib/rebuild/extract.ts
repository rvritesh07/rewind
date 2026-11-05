// Turn a text-based PDF into clean lines (with a "right-column number" hint for marks).
// Scanned PDFs return almost no text — the caller then sends them to OCR / review.
import { getDocumentProxy } from "unpdf";

export type Line = { text: string; page: number; rightNum?: number; size: number };

export async function pdfLines(bytes: Uint8Array): Promise<{ lines: Line[]; pages: number }> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const out: Line[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    type It = { str: string; x: number; y: number; w: number; h: number };
    const items: It[] = [];
    for (const raw of tc.items as Array<{ str?: string; transform?: number[]; width?: number; height?: number }>) {
      if (!raw.str || !raw.transform || !raw.str.trim()) continue;
      // Rotated text is a watermark or stamp, never part of the paper.
      if (Math.abs(raw.transform[1]) > 0.01 || Math.abs(raw.transform[2]) > 0.01) continue;
      items.push({ str: raw.str, x: raw.transform[4], y: raw.transform[5], w: raw.width || 0, h: raw.height || Math.abs(raw.transform[3]) || 10 });
    }
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: It[][] = [];
    for (const it of items) {
      const row = rows.find((r) => Math.abs(r[0].y - it.y) <= Math.max(2.5, it.h * 0.35));
      if (row) row.push(it); else rows.push([it]);
    }
    rows.sort((a, b) => b[0].y - a[0].y);
    for (const r of rows) {
      r.sort((a, b) => a.x - b.x);
      let text = ""; let lastEnd = -1;
      for (const it of r) {
        if (lastEnd >= 0 && it.x - lastEnd > Math.max(1.5, it.h * 0.25) && !text.endsWith(" ")) text += " ";
        text += it.str; lastEnd = it.x + it.w;
      }
      text = text.replace(/\s+/g, " ").trim(); if (!text) continue;
      const last = r[r.length - 1];
      let rightNum: number | undefined;
      // A short number sitting at the far right of the page is almost always the marks column.
      if (r.length > 1 && /^\(?\[?\d{1,2}\]?\)?$/.test(last.str.trim()) && last.x > vp.width * 0.82) {
        rightNum = Number(last.str.replace(/\D/g, ""));
        text = text.slice(0, text.length - last.str.trim().length).trim();
      }
      out.push({ text, page: p, rightNum, size: r[0].h });
    }
  }
  return { lines: out, pages: pdf.numPages };
}
