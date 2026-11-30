"use client";
// An element drawn into a real A4 PDF in the browser and saved straight away (no print dialog). The browser draws the
// text, so Hindi and typeset maths come out right. Used by "Download PDF" on retyped papers and Revi's answer key.
export const A4W = 794; // px at 96 dpi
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


/** Draw `el` (laid out A4W px wide) page by page into an A4 PDF named `name`.pdf. */
export async function drawPdf(el: HTMLElement, name: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  // phones refuse canvases over ~16M pixels or 32k px tall: long pages get a slightly lower resolution instead of failing
  const tall = Math.max(el.scrollHeight, 1);
  const scale = Math.max(1, Math.min(2, Math.sqrt(15e6 / (A4W * tall)), 32000 / tall));
  const canvas = await html2canvas(el, { scale, backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: A4W });
  const ctx = canvas.getContext("2d")!; const pageH = A4H * scale;
  const pdf = new jsPDF({ orientation: "p", unit: "pt", format: "a4", compress: true });
  const pw = pdf.internal.pageSize.getWidth();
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
  pdf.save(`${name}.pdf`);
}
