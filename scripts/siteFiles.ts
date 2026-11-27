// Helpers for GitHub jobs: read and write paper PDFs wherever they live (Supabase Storage or R2).
// R2 files go through the site's own API with the service role key, so the jobs need no R2 secrets.
import type { SupabaseClient } from "@supabase/supabase-js";

export const SITE = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://rewind-pyq.vercel.app").replace(/\/$/, "");
const BUCKET = "papers";
// trimmed: a key pasted into GitHub with a trailing space or line break must still match
const KEYS = () => [process.env.DATA_SYNC_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY].map((k) => (k || "").trim()).filter(Boolean);
/** POST to the site with the jobs' key; if the site refuses it (403), the other key is tried before giving up. */
export async function sitePost(path: string, body: unknown): Promise<Response> {
  let r: Response | null = null;
  for (const k of KEYS()) {
    r = await fetch(`${SITE}${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${k}` }, body: JSON.stringify(body) });
    if (r.status !== 403) return r;
    console.warn(`the site refused a key for ${path} (403); trying the next one`);
  }
  return r ?? new Response(JSON.stringify({ error: "no key set" }), { status: 401 });
}
export const isR2 = (p: string) => p.startsWith("r2/");

export async function readFile(sb: SupabaseClient, path: string): Promise<Uint8Array> {
  if (isR2(path)) {
    // a short admin-only read link (the public /api/file only serves published papers to real browsers)
    const l = await sitePost("/api/storage/presign", { path, get: true });
    const j = (await l.json().catch(() => ({}))) as { url?: string; error?: string };
    if (!l.ok || !j.url) throw new Error(`R2 read link failed (${l.status}) ${j.error || ""}`);
    const r = await fetch(j.url);
    if (!r.ok) throw new Error(`R2 read failed (${r.status})`);
    return new Uint8Array(await r.arrayBuffer());
  }
  const dl = await sb.storage.from(BUCKET).download(path);
  if (dl.error) throw dl.error;
  return new Uint8Array(await dl.data.arrayBuffer());
}
/** Ask the site for an R2 upload link. Returns null when R2 isn't set up on the site yet. */
export async function presign(path: string): Promise<{ path: string; url: string } | null> {
  const r = await sitePost("/api/storage/presign", { path });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `presign failed (${r.status})`);
  return j.fallback ? null : j;
}
export async function putSigned(url: string, bytes: Uint8Array) {
  const r = await fetch(url, { method: "PUT", body: bytes, headers: { "content-type": "application/pdf" } });
  if (!r.ok) throw new Error(`R2 upload failed (${r.status}) ${(await r.text()).slice(0, 200)}`);
}
/** Overwrite a stored file in place. */
export async function writeFile(sb: SupabaseClient, path: string, bytes: Uint8Array) {
  if (isR2(path)) { const s = await presign(path); if (!s) throw new Error("R2 not set up on the site"); await putSigned(s.url, bytes); return; }
  const up = await sb.storage.from(BUCKET).update(path, bytes, { contentType: "application/pdf", upsert: true, cacheControl: "31536000" });
  if (up.error) throw up.error;
}
