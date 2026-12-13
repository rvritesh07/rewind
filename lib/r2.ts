import "server-only";
import { AwsClient } from "aws4fetch";

// Cloudflare R2 (S3-compatible) for paper PDFs. Files stored there are recorded with an "r2/" prefix in file_path.
const env = () => ({ acct: process.env.R2_ACCOUNT_ID, key: process.env.R2_ACCESS_KEY_ID, sec: process.env.R2_SECRET_ACCESS_KEY || process.env.R2_SECRET_ACCESS_KE, bucket: process.env.R2_BUCKET || "rewind-papers" });
export const R2_PREFIX = "r2/";
export const r2On = () => { const e = env(); return !!(e.acct && e.key && e.sec); };
// A GitHub job holds no R2 keys — only DATA_SYNC_KEY — so when the keys are missing every read and write goes through
// the site, which has them (scripts/siteFiles, the same path lib/paperFiles already used). Without this, anything that
// reached r2Put or r2Signed from a job died on "accessKeyId is a required option"; 56,087 crawled papers were lost
// that way before anyone noticed, because the error looked like a credentials problem rather than a missing fallback.
const viaSite = () => !r2On() && !!process.env.DATA_SYNC_KEY;
const site = () => import("../scripts/siteFiles");
export const isR2 = (path: string | null | undefined) => !!path && path.startsWith(R2_PREFIX);
let c: AwsClient | null = null;
const client = () => {
  const e = env();
  if (!e.key || !e.sec || !e.acct) throw new Error("storage: R2 is not set up here (no keys, and no DATA_SYNC_KEY to ask the site)");
  if (!c) c = new AwsClient({ accessKeyId: e.key, secretAccessKey: e.sec, service: "s3", region: "auto" });
  return c;
};
const objUrl = (key: string) => { const e = env(); return `https://${e.acct}.r2.cloudflarestorage.com/${e.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`; };
const keyOf = (path: string) => (isR2(path) ? path.slice(R2_PREFIX.length) : path);

export async function r2Put(path: string, body: Uint8Array | ArrayBuffer | Blob, type = "application/pdf") {
  // Sign first, then send the bytes ourselves. Passing a signed Request (with its body) through the server's fetch sent
  // it without a length, which R2 refuses with 411 Length Required.
  const bytes = body instanceof Blob ? new Uint8Array(await body.arrayBuffer()) : body instanceof Uint8Array ? body : new Uint8Array(body);
  if (viaSite()) {
    const { presign, putSigned } = await site();
    const s = await presign(path); if (!s) throw new Error("storage: R2 is not set up on the site");
    await putSigned(s.url, bytes, type); return;
  }
  // R2 now and then answers 503 "slow down" / 500 under load: try again a little later (3 tries) before giving up
  let status = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((res) => setTimeout(res, attempt * 1500));
    const signed = await client().sign(objUrl(keyOf(path)), { method: "PUT", headers: { "content-type": type, "cache-control": "public, max-age=31536000" } });
    const r = await fetch(signed.url, { method: "PUT", headers: signed.headers, body: bytes, cache: "no-store" }); // a byte array: fetch sends Content-Length
    if (r.ok) return;
    status = r.status; await r.body?.cancel().catch(() => {});
    if (!(status >= 500 || status === 429)) break;
  }
  throw new Error(`R2 upload failed (${status}${status === 411 ? ": length missing" : ""})`);
}
export async function r2Delete(path: string) {
  // the site signs reads and writes for a job, but not deletes: say so plainly rather than failing inside the signer
  if (viaSite()) throw new Error("storage: deleting needs the R2 keys, which this job doesn't have");
  const r = await client().fetch(objUrl(keyOf(path)), { method: "DELETE" });
  if (!r.ok && r.status !== 404) throw new Error(`R2 delete failed (${r.status})`);
}
export async function r2Head(path: string): Promise<number | null> {
  if (viaSite()) { const r = await fetch(await r2Signed(path, { expires: 120 }), { method: "HEAD" }); return r.ok ? Number(r.headers.get("content-length") || 0) : null; }
  const r = await client().fetch(objUrl(keyOf(path)), { method: "HEAD" });
  return r.ok ? Number(r.headers.get("content-length") || 0) : null;
}
/** Time-limited link: GET for viewing/downloading, PUT for direct uploads from the browser or jobs. */
export async function r2Signed(path: string, o: { method?: "GET" | "PUT"; expires?: number; filename?: string } = {}) {
  if (viaSite()) {
    const { sitePost } = await site();
    const r = await sitePost("/api/storage/presign", { path, get: (o.method || "GET") === "GET" });
    const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
    if (!r.ok || !j.url) throw new Error(`storage link failed (${r.status}) ${j.error || ""}`);
    return j.url;
  }
  const u = new URL(objUrl(keyOf(path)));
  u.searchParams.set("X-Amz-Expires", String(o.expires || 3600));
  if (o.filename) u.searchParams.set("response-content-disposition", `attachment; filename="${o.filename.replace(/"/g, "")}"`);
  const s = await client().sign(new Request(u.toString(), { method: o.method || "GET" }), { aws: { signQuery: true } });
  return s.url;
}

// Diagrams and clean scans shown inside retyped papers: kept on R2 under figures/, shown through /fig/<path>
// (public — they are part of published papers). Older ones were in Supabase's public "figures" folder and were moved.
export const FIG_PREFIX = "r2/figures/";
export async function saveFigure(path: string, data: Uint8Array | Buffer, type: string) {
  await r2Put(FIG_PREFIX + path, new Uint8Array(data), type);
  return `/fig/${path}`;
}
export async function r2Get(path: string): Promise<Response> {
  if (viaSite()) return fetch(await r2Signed(path, { expires: 300 }));
  return client().fetch(objUrl(keyOf(path)), { method: "GET" });
}
