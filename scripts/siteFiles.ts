// Helpers for GitHub jobs: read and write paper PDFs on R2 through the site's own API (DATA_SYNC_KEY), so the jobs need
// no R2 secrets.

// the jobs call the site's workers.dev address: Cloudflare's Bot Fight Mode on rewindpyq.com challenges GitHub's machines
export const SITE = (process.env.SITE_URL || "https://rewind-site.rkritesh2580.workers.dev").replace(/\/$/, "");
// trimmed: a key pasted into GitHub with a trailing space or line break must still match
const KEYS = () => [process.env.DATA_SYNC_KEY].map((k) => (k || "").trim()).filter(Boolean);
/** POST to the site with the jobs' key. */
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

export async function readFile(_sb: unknown, path: string): Promise<Uint8Array> {
  if (isR2(path)) {
    // a short admin-only read link (the public /api/file only serves published papers to real browsers)
    const l = await sitePost("/api/storage/presign", { path, get: true });
    const j = (await l.json().catch(() => ({}))) as { url?: string; error?: string };
    if (!l.ok || !j.url) throw new Error(`R2 read link failed (${l.status}) ${j.error || ""}`);
    const r = await fetch(j.url);
    if (!r.ok) throw new Error(`R2 read failed (${r.status})`);
    return new Uint8Array(await r.arrayBuffer());
  }
  throw new Error(`not on R2: ${path}`); // every paper file lives on R2
}
/** Ask the site for an R2 upload link. Returns null when R2 isn't set up on the site yet. */
export async function presign(path: string): Promise<{ path: string; url: string } | null> {
  const r = await sitePost("/api/storage/presign", { path });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `presign failed (${r.status})`);
  return j.fallback ? null : j;
}
export async function putSigned(url: string, bytes: Uint8Array, type = "application/pdf") {
  const r = await fetch(url, { method: "PUT", body: bytes, headers: { "content-type": type } });
  if (!r.ok) throw new Error(`R2 upload failed (${r.status}) ${(await r.text()).slice(0, 200)}`);
}
/** Overwrite a stored file in place. */
export async function writeFile(_sb: unknown, path: string, bytes: Uint8Array) {
  if (isR2(path)) { const s = await presign(path); if (!s) throw new Error("R2 not set up on the site"); await putSigned(s.url, bytes); return; }
  throw new Error(`not on R2: ${path}`);
}
