import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getBinary, getText } from "./fetcher";
import { r2Delete, r2Put } from "../r2";

// Papers that a third-party site shows only as page images (AglaSem's viewer: one JPEG per page). Used when the scan
// itself is clean — the board's own paper, with no mark, link or watermark of the site on its pages. The site's own
// pages (its cover, ads) are left out by the person reviewing; the paper's pages go into one PDF unchanged.
// Pages are read the polite way (robots.txt respected, RewindBot user agent).

const HOSTS = new Set(["cdn.aglasem.com"]);
const MAX_IMG = 15 * 1024 * 1024;
const okUrl = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && HOSTS.has(x.host); } catch { return false; } };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "paper";

async function images(urls: string[]) {
  if (!urls.length || urls.length > 120) throw new Error("1–120 pages");
  for (const u of urls) if (!okUrl(u)) throw new Error(`not an allowed image address: ${u}`);
  const out: Uint8Array[] = new Array(urls.length);
  for (let i = 0; i < urls.length; i += 6) {
    const got = await Promise.all(urls.slice(i, i + 6).map((u) => getBinary(u, MAX_IMG)));
    got.forEach((b, k) => { out[i + k] = b; });
  }
  return out;
}

/** AglaSem: a listing page (/org/…) → its documents; a document id → title and page count. */
export async function aglasemList(path: string) {
  if (!/^\/org\/[a-z0-9\-/]+$/i.test(path)) throw new Error("bad listing path");
  const html = await getText(`https://docs.aglasem.com${path}`);
  const seen = new Map<string, string>();
  for (const m of html.matchAll(/href="(?:https:\/\/docs\.aglasem\.com)?\/view\/([0-9a-f-]{36})"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const t = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/Updated.*$/, "").trim();
    if (t && !seen.has(m[1])) seen.set(m[1], t);
  }
  return [...seen.entries()].map(([id, title]) => ({ id, title }));
}
export async function aglasemDoc(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("bad id");
  const html = await getText(`https://docs.aglasem.com/view/${id}`);
  const pages = Number((html.match(/"numberOfPages"\s*:\s*(\d+)/) || [])[1] || 0);
  const title = ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const urls = Array.from({ length: pages }, (_x, i) => `https://cdn.aglasem.com/aglasem-doc/${id}/${i + 1}.jpg`);
  return { id, title, pages, view: `https://docs.aglasem.com/view/${id}`, urls };
}

/** Thumbnails of the pages in one grid (row by row, in order), plus an optional enlarged strip of one page. */
export async function imageSheet(urls: string[], o: { cols?: number; width?: number; strip?: { index: number; from: number; to: number; width?: number } } = {}) {
  const sharp = (await import("sharp")).default;
  const bufs = await images(urls);
  const cols = Math.min(12, Math.max(1, o.cols || 8)), w = Math.min(500, Math.max(80, o.width || 160));
  const tiles = await Promise.all(bufs.map((b) => sharp(Buffer.from(b)).resize({ width: w }).flatten({ background: "#ffffff" }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: "#c00000" }).jpeg({ quality: 70 }).toBuffer({ resolveWithObject: true })));
  const tw = w + 8, th = Math.max(...tiles.map((t) => t.info.height));
  const rows = Math.ceil(tiles.length / cols);
  const parts: Array<{ input: Buffer; left: number; top: number }> = tiles.map((t, k) => ({ input: t.data, left: (k % cols) * tw, top: Math.floor(k / cols) * th }));
  let height = rows * th, width = cols * tw;
  if (o.strip && bufs[o.strip.index]) {
    const sw = Math.min(1400, o.strip.width || 1000);
    const img = sharp(Buffer.from(bufs[o.strip.index])).resize({ width: sw }).flatten({ background: "#ffffff" });
    const meta = await img.clone().jpeg().toBuffer({ resolveWithObject: true });
    const top = Math.floor(meta.info.height * Math.max(0, Math.min(1, o.strip.from))), bottom = Math.ceil(meta.info.height * Math.max(0, Math.min(1, o.strip.to)));
    const strip = await sharp(meta.data).extract({ left: 0, top, width: meta.info.width, height: Math.max(10, bottom - top) }).jpeg({ quality: 80 }).toBuffer({ resolveWithObject: true });
    parts.push({ input: strip.data, left: 0, top: height + 8 });
    height += strip.info.height + 8; width = Math.max(width, strip.info.width);
  }
  const out = await sharp({ create: { width, height, channels: 3, background: "#dddddd" } }).composite(parts).jpeg({ quality: 72 }).toBuffer();
  return { pages: urls.length, image: out.toString("base64") };
}

/** The chosen pages → one PDF (each page the site's image, unchanged) → filed as a paper. */
export async function imagesToPaper(sb: SupabaseClient, b: { urls: string[]; subject_id: string; year: number; variant: string; language: string; sourceUrl: string; name?: string; tag?: string }) {
  if (!/^https:\/\//.test(b.sourceUrl)) throw new Error("source address missing");
  if (!(Number.isInteger(b.year) && b.year >= 1990 && b.year <= new Date().getFullYear())) throw new Error("bad year");
  const { data: subj } = await sb.from("subjects").select("id").eq("id", b.subject_id).maybeSingle();
  if (!subj) throw new Error("subject not found");
  const bufs = await images(b.urls);
  const sharp = (await import("sharp")).default;
  const { jsPDF } = await import("jspdf");
  let doc: InstanceType<typeof jsPDF> | null = null;
  for (const buf of bufs) {
    const meta = await sharp(Buffer.from(buf)).metadata();
    const jpg = meta.format === "jpeg" ? Buffer.from(buf) : await sharp(Buffer.from(buf)).jpeg({ quality: 90 }).toBuffer();
    const W = 595.28, H = Math.round((W * (meta.height || 842)) / (meta.width || 595)) || 842;
    if (!doc) doc = new jsPDF({ unit: "pt", format: [W, H], orientation: H >= W ? "portrait" : "landscape", compress: true });
    else doc.addPage([W, H], H >= W ? "portrait" : "landscape");
    doc.addImage(new Uint8Array(jpg), "JPEG", 0, 0, W, H, undefined, "NONE");
  }
  const data = new Uint8Array(doc!.output("arraybuffer"));
  const file_path = `r2/auto/relay/${slug(b.tag || "site")}/${slug(b.name || "paper")}-${Math.random().toString(36).slice(2, 8)}.pdf`;
  await r2Put(file_path, data);
  const { data: paper, error } = await sb.from("papers").insert({ subject_id: b.subject_id, year: b.year, variant: b.variant, language: b.language, file_path, file_size: data.byteLength, source_url: b.sourceUrl, origin: "third_party", verified: false, published: true }).select("id").single();
  if (error) { await r2Delete(file_path).catch(() => {}); return { status: error.code === "23505" ? "already on the site" : error.message }; }
  return { status: "published", paper_id: paper.id, size: data.byteLength, pages: bufs.length };
}
