// PDF pages → JPEG images on the server (crawler, GitHub jobs), so diagrams can be found and cut out like on the upload page.
// MuPDF runs as WebAssembly: no system packages needed.
export async function pdfToImages(bytes: Uint8Array, opts: { maxPages?: number; width?: number } = {}): Promise<Array<{ mime: string; data: string }>> {
  const mupdf = await import("mupdf");
  const sharp = (await import("sharp")).default;
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const n = Math.min(doc.countPages(), opts.maxPages ?? 12); const want = opts.width ?? 1400;
  const out: Array<{ mime: string; data: string }> = [];
  for (let i = 0; i < n; i++) {
    const page = doc.loadPage(i);
    const [x0, , x1] = page.getBounds(); const s = Math.min(3, Math.max(1, want / Math.max(1, x1 - x0)));
    const pix = page.toPixmap(mupdf.Matrix.scale(s, s), mupdf.ColorSpace.DeviceRGB, false, true);
    const png = pix.asPNG();
    const jpg = await sharp(Buffer.from(png)).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
    out.push({ mime: "image/jpeg", data: jpg.toString("base64") });
    pix.destroy?.(); page.destroy?.();
  }
  doc.destroy?.();
  return out;
}
