import "server-only";
import { claimsOf } from "@/lib/auth";
import { createHash } from "node:crypto";
import { syncKey } from "./d1";
import { rateHit } from "./limits";
import { isR2, r2Signed } from "./r2";
import { fileUrl } from "@/lib/util";
import { dataFetch } from "./dataFetch";
import { ipOf } from "@/lib/human";

// Shared by /api/ai and /api/ai/upload: talks to Rewind's Cloudflare AI service, limits new AI work per visitor,
// and turns PDFs and photos into what the AI reads (text, or page pictures).
const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
export type Q = { key: string; n: string; text: string; marks?: number; options?: string[]; figure?: boolean; section?: string };

// the data service's key: DATA_SYNC_KEY (never sent to browsers)
export async function svc<T>(path: string, body: unknown): Promise<T> {
  const r = await dataFetch(`${API}/ai/${path}`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": await syncKey() }, body: JSON.stringify(body), cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as T & { error?: string; info?: unknown };
  if (j.info) console.log("ai read", path, JSON.stringify(j.info)); // how a paper's reading went (pieces, model, errors)
  if (!r.ok) throw new Error(j.error || `service ${r.status}`);
  return j;
}


/** The signed-in student making the request (the browser sends its Rewind session token), or null. */
export async function userOf(req: Request): Promise<string | null> {
  return (await claimsOf(req))?.sub || null;
}

// Limits on NEW AI work, per signed-in student (saved answers and papers already read are always free):
//   answers: 40 per 10 minutes, 200 a day · new papers or photo sets: 10 per 10 minutes, 40 a day.
// A loose per-network cap only stops scripted abuse — a whole class on one Wi-Fi never reaches it.
const RULES = {
  answer: { user: [[600, 40], [86400, 200]], ip: [[86400, 3000]] },
  read: { user: [[600, 10], [86400, 40]], ip: [[86400, 600]] },
} as const;
/** "" = allowed; "soon" = wait for the 10 minutes to pass; "day" = done for today. Fails open if the counter is down. */
export async function limitOf(req: Request, kind: "answer" | "read", uid: string): Promise<"" | "soon" | "day"> {
  const ip = ipOf(req);
  try {
    for (const [win, max] of RULES[kind].user) if (!(await rateHit([`ai:${kind}:u:${uid}`], win, max))) return win < 86400 ? "soon" : "day";
    for (const [win, max] of RULES[kind].ip) if (!(await rateHit([`ai:${kind}:ip:${ip}`], win, max))) return "day";
  } catch { /* fail open */ }
  return "";
}
/** What a student is told at a limit. */
export const LIMITED = { soon: "That's a lot at once. Wait 10 minutes, then continue.", day: "That's all the new answers for today. Saved answers still open." };

export async function storedPdf(path: string) {
  const url = isR2(path) ? await r2Signed(path, { expires: 300 }) : fileUrl(path);
  const r = await fetch(url, { cache: "no-store" }); if (!r.ok) throw new Error("could not open the PDF");
  return new Uint8Array(await r.arrayBuffer());
}

export async function pdfText(bytes: Uint8Array, maxPages = 30) {
  const mupdf = await import("mupdf"); const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const n = Math.min(doc.countPages(), maxPages); let text = "";
  for (let i = 0; i < n; i++) { const pg = doc.loadPage(i); text += `${pg.toStructuredText("preserve-whitespace").asText()}\n`; pg.destroy?.(); }
  doc.destroy?.();
  return text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}
export const hasText = (t: string) => t.replace(/\s/g, "").length >= 300;

/** Each page as a JPEG (base64), sized for reading. */
export async function pdfImages(bytes: Uint8Array, maxPages = 12) {
  const mupdf = await import("mupdf"); const sharp = (await import("sharp")).default;
  const doc = mupdf.Document.openDocument(bytes, "application/pdf"); const out: string[] = [];
  const n = Math.min(doc.countPages(), maxPages);
  for (let i = 0; i < n; i++) {
    const pg = doc.loadPage(i); const [x0, , x1] = pg.getBounds(); const s = 1200 / Math.max(1, x1 - x0);
    const pix = pg.toPixmap(mupdf.Matrix.scale(s, s), mupdf.ColorSpace.DeviceRGB, false, true);
    out.push((await sharp(Buffer.from(pix.asPNG())).grayscale().jpeg({ quality: 65 }).toBuffer()).toString("base64"));
    pix.destroy?.(); pg.destroy?.();
  }
  doc.destroy?.();
  return out;
}
export async function photoImage(bytes: Uint8Array) {
  const sharp = (await import("sharp")).default;
  return (await sharp(Buffer.from(bytes)).rotate().resize({ width: 1200, height: 1800, fit: "inside", withoutEnlargement: true }).grayscale().jpeg({ quality: 65 }).toBuffer()).toString("base64");
}

/** The same files always get the same id, so a paper two students photograph identically is read once. */
export function uploadId(files: Uint8Array[]) {
  const h = createHash("sha256"); for (const f of files) h.update(f); const x = h.digest("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-a${x.slice(17, 20)}-${x.slice(20, 32)}`;
}
export const UPLOAD_PREFIX = "ai-upload";

export type Read = { questions?: Q[]; pending?: boolean; done?: number; total?: number; need_text?: boolean; info?: unknown };
/** Start (or continue) reading a PDF into questions: its text if it has one, otherwise pictures of its pages. */
export async function startPdf(id: string, bytes: Uint8Array) {
  const text = await pdfText(bytes);
  return hasText(text) ? svc<Read>("questions", { paper_id: id, text }) : svc<Read>("questions", { paper_id: id, images: await pdfImages(bytes) });
}
// On Cloudflare, MuPDF and sharp can't run: the paper is read by the rewind-heavy container (workers/heavy), reached
// through the site's HEAVY_APP binding with the site's own settings (as workers/site/worker.ts does). In the container
// itself, and locally, there's no binding and it's read right here.
type Front = { serve(req: Request, vars: Record<string, string>): Promise<Response> };
const cfEnv = () => (globalThis as unknown as Record<symbol, { env?: Record<string, unknown> & { HEAVY_APP?: Front } } | undefined>)[Symbol.for("__cloudflare-context__")]?.env;
/** Hand a reading job to the container, with the site's own settings (as workers/site/worker.ts does). */
async function heavy(env: NonNullable<ReturnType<typeof cfEnv>>, body: unknown): Promise<Read> {
  const vars = Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => typeof e[1] === "string"));
  const r = await env.HEAVY_APP!.serve(new Request("https://heavy/api/ai/read", { method: "POST", headers: { "content-type": "application/json", "x-sync-key": await syncKey() },
    body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) }), vars);
  if (!r.ok) throw new Error(`paper reader ${r.status}`);
  return (await r.json()) as Read;
}

/** Start reading a published paper's stored PDF: in the container (app/api/ai/read) on Cloudflare, else here. */
export async function readStored(id: string, path: string): Promise<Read> {
  const env = cfEnv();
  if (!env?.HEAVY_APP) return startPdf(id, await storedPdf(path));
  return heavy(env, { id, path });
}

/** base64 in chunks: one spread of a few MB would overflow the stack */
export const b64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };

/** Read what a student just uploaded — their own PDF, or photos of a paper. MuPDF and sharp can't run on Workers,
 *  so the files go to the container the same way a published paper's PDF does; nothing is stored. */
export async function readUpload(id: string, files: Uint8Array[], pdf: boolean): Promise<Read> {
  const env = cfEnv();
  if (!env?.HEAVY_APP) return pdf ? startPdf(id, files[0]) : svc<Read>("questions", { paper_id: id, images: await Promise.all(files.map(photoImage)) });
  // shortcut: the files travel as base64 (~1.4x), fine under the route's 4.2 MB cap; upgrade to a stream if that cap rises
  return heavy(env, pdf ? { id, pdf: b64(files[0]) } : { id, photos: files.map(b64) });
}
