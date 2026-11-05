import "server-only";
// "Original (clean scan)": the uploaded pages, cleaned like a scanner app would — straightened, background
// whitened, text darkened, greyscale and compressed (~100 KB a page). Only made for papers that have figures,
// so the exact printed diagrams are always one tap away.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ScanPage } from "./types";

type Sharp = typeof import("sharp");

// Finds the small tilt (±4°) that makes text lines most horizontal: rows of a level page are either ink or gap,
// so the variance of the row sums peaks at the right angle.
async function skew(sharp: Sharp, buf: Buffer): Promise<number> {
  const base = await sharp(buf).greyscale().resize({ width: 420 }).normalise().toBuffer();
  let best = 0, bestV = -1;
  for (let a = -4; a <= 4.001; a += 0.5) {
    const { data, info } = await sharp(base).rotate(a, { background: "#ffffff" }).threshold(150).raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height, ch = info.channels; const x0 = Math.floor(W * 0.1), x1 = Math.ceil(W * 0.9);
    const rows: number[] = [];
    for (let y = Math.floor(H * 0.08); y < H * 0.92; y++) { let s = 0; for (let x = x0; x < x1; x++) if (data[(y * W + x) * ch] < 128) s++; rows.push(s); }
    const m = rows.reduce((p, v) => p + v, 0) / (rows.length || 1);
    const v = rows.reduce((p, r) => p + (r - m) ** 2, 0) / (rows.length || 1);
    if (v > bestV * 1.02) { bestV = v; best = a; } // only move off 0° for a clear gain
  }
  return best;
}

// The sheet itself inside a photo: rows / columns that are mostly bright. Cuts away the table or floor around it.
async function paperBox(sharp: Sharp, buf: Buffer) {
  const { data, info } = await sharp(buf).greyscale().resize({ width: 300 }).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; const sorted = Uint8Array.from(data).sort();
  const thr = (sorted[Math.floor(sorted.length * 0.5)] + sorted[Math.floor(sorted.length * 0.97)]) / 2 * 0.8;
  const bright = (x: number, y: number) => data[y * W + x] >= thr;
  const rowOk = (y: number) => { let n = 0; for (let x = 0; x < W; x++) if (bright(x, y)) n++; return n > W * 0.55; };
  let t = 0, b = H - 1; while (t < H / 3 && !rowOk(t)) t++; while (b > (H * 2) / 3 && !rowOk(b)) b--;
  const colOk = (x: number) => { let n = 0; for (let y = t; y <= b; y++) if (bright(x, y)) n++; return n > (b - t + 1) * 0.55; };
  let l = 0, r = W - 1; while (l < W / 3 && !colOk(l)) l++; while (r > (W * 2) / 3 && !colOk(r)) r--;
  if ((r - l) * (b - t) < W * H * 0.4) return null;
  const k = 1 / W; return { l: l * k, t: t / H, r: (r + 1) * k, b: (b + 1) / H };
}

export async function cleanPage(buf: Buffer): Promise<{ data: Buffer; w: number; h: number }> {
  const sharp = (await import("sharp")).default;
  const img = sharp(buf).rotate().flatten({ background: "#ffffff" });
  const meta = await sharp(buf).metadata();
  const a = await skew(sharp, buf).catch(() => 0);
  let b = await img.greyscale().toBuffer();
  if (a) b = await sharp(b).rotate(a, { background: "#808080" }).toBuffer(); // grey corners: not "paper", so they get cut
  const box = await paperBox(sharp, b).catch(() => null);
  if (box && (box.l > 0.01 || box.t > 0.01 || box.r < 0.99 || box.b < 0.99)) {
    const m = await sharp(b).metadata(); const w = m.width || 0, h = m.height || 0;
    const inset = 0.006; // a hair inside the sheet's edge, so its shadow line goes too
    const left = Math.round((box.l + inset) * w), top = Math.round((box.t + inset) * h);
    b = await sharp(b).extract({ left, top, width: Math.max(1, Math.round((box.r - inset) * w) - left), height: Math.max(1, Math.round((box.b - inset) * h) - top) }).toBuffer();
  }
  // even out shadows: divide by a heavily blurred copy (the "paper" brightness), then whiten / darken
  const W = Math.min(1400, meta.width || 1400);
  const px = await sharp(b).resize({ width: W, withoutEnlargement: true }).greyscale().extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const pw = px.info.width, ph = px.info.height, small = await sharp(px.data, { raw: { width: pw, height: ph, channels: 1 } }).resize({ width: 60 }).median(5).png().toBuffer();
  const bg = await sharp(small).resize({ width: pw, height: ph, fit: "fill", kernel: "cubic" }).blur(8).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  if (px.info.channels !== 1 || bg.info.channels !== 1 || bg.data.length !== px.data.length) throw new Error(`scan: bad channels ${px.info.channels}/${bg.info.channels}`);
  const out = Buffer.alloc(px.data.length);
  for (let i = 0; i < px.data.length; i++) {
    const r = Math.min(1, px.data[i] / Math.max(40, bg.data[i])); // 1 = paper
    const v = r > 0.9 ? 255 : r < 0.45 ? 0 : Math.round(((r - 0.45) / 0.45) ** 1.3 * 255);
    out[i] = v;
  }
  const t = await sharp(out, { raw: { width: pw, height: ph, channels: 1 } }).trim({ background: "#ffffff", threshold: 20 }).toBuffer({ resolveWithObject: true }).catch(() => null);
  let fin = t?.data && t.info.width > pw * 0.5 ? sharp(t.data, { raw: { width: t.info.width, height: t.info.height, channels: t.info.channels as 1 } }) : sharp(out, { raw: { width: pw, height: ph, channels: 1 } });
  fin = fin.extend({ top: 24, bottom: 24, left: 24, right: 24, background: "#ffffff" }).sharpen({ sigma: 0.6 });
  const { data, info } = await fin.jpeg({ quality: 62, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

export async function makeScan(sb: SupabaseClient, images: Array<{ data: string }>): Promise<ScanPage[]> {
  const { data: bk } = await sb.storage.getBucket("figures");
  if (!bk) await sb.storage.createBucket("figures", { public: true, fileSizeLimit: 5 * 1024 * 1024, allowedMimeTypes: ["image/webp", "image/jpeg", "image/png"] });
  const year = new Date().getFullYear(); const id = crypto.randomUUID();
  const pages = await Promise.all(images.map(async (im, i) => {
    const c = await cleanPage(Buffer.from(im.data, "base64"));
    const path = `scans/${year}/${id}-${i + 1}.jpg`;
    const up = await sb.storage.from("figures").upload(path, c.data, { contentType: "image/jpeg", upsert: true });
    if (up.error) throw new Error(up.error.message);
    return { src: sb.storage.from("figures").getPublicUrl(path).data.publicUrl, w: c.w, h: c.h, kb: Math.round(c.data.length / 1024) };
  }));
  return pages;
}
