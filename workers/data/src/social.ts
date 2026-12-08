// Rewind's Instagram posts (made by scripts/social/post.mjs, daily from .github/workflows/social.yml):
//   POST /social/upload  {id, image (base64 JPEG), images? (a carousel: 2–10, the first = image), caption, publish_at}
//                        an id starting "story-" goes out as a story (1080 × 1920; Instagram shows no caption on one)
//                        (x-sync-key) → kept in R2 (social/<id>.jpg, then social/<id>-2.jpg …) and
//                        in D1 (social_posts) as "pending"; answers the public picture address and a Skip link
//   GET  /social/<id>.jpg  the picture, public (Instagram fetches it from here to publish)
//   GET  /social/skip?id=&s=  Ritesh's "don't post this one" link (signed; from the phone notification)
// The 5-minute cron publishes a pending post once its time comes, through Instagram's official API (the
// IG_ACCESS_TOKEN secret: a system-user key that doesn't expire).
import { ntfy } from "./ntfy";

export interface SocialEnv { DB: D1Database; PAPERS?: R2Bucket; SYNC_KEY?: string; IG_ACCESS_TOKEN?: string }
const IG = "17841445837588967"; // @rewindpyq
const GRAPH = "https://graph.facebook.com/v23.0";
const BASE = "https://rewind-data.rkritesh2580.workers.dev";
const TABLE = "CREATE TABLE IF NOT EXISTS social_posts (id TEXT PRIMARY KEY, caption TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', publish_at TEXT NOT NULL, media_id TEXT, error TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))";
const ID = /^[a-z0-9-]{3,60}$/;
const slide = (id: string, i: number) => `social/${id}${i > 1 ? `-${i}` : ""}.jpg`; // a carousel's i-th picture (1-based)

async function sig(key: string, id: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`skip:${id}`)))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export async function socialRoute(req: Request, env: SocialEnv, url: URL): Promise<Response | null> {
  if (!url.pathname.startsWith("/social/")) return null;
  const pic = url.pathname.match(/^\/social\/([a-z0-9-]{3,60})\.jpg$/);
  if (pic && req.method === "GET") {
    const o = await env.PAPERS?.get(`social/${pic[1]}.jpg`); if (!o) return new Response("Not found", { status: 404 });
    return new Response(o.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400" } });
  }
  if (url.pathname === "/social/skip" && req.method === "GET") {
    const id = url.searchParams.get("id") || "";
    if (!env.SYNC_KEY || !ID.test(id) || url.searchParams.get("s") !== (await sig(env.SYNC_KEY, id))) return new Response("This link isn't valid.", { status: 403 });
    await env.DB.prepare(TABLE).run();
    const r = await env.DB.prepare("UPDATE social_posts SET status = 'skipped' WHERE id = ? AND status = 'pending'").bind(id).run();
    const msg = r.meta.changes ? "Skipped. This post won't go out." : "Too late or already handled: this post isn't waiting any more.";
    return new Response(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font:18px system-ui;padding:40px;text-align:center">${msg}</body>`, { headers: { "content-type": "text/html; charset=utf-8" } });
  }
  if (url.pathname === "/social/list" && req.method === "GET") { // for the daily job: what's been made already
    if (!env.SYNC_KEY || req.headers.get("x-sync-key") !== env.SYNC_KEY) return json({ error: "unauthorized" }, 401);
    await env.DB.prepare(TABLE).run();
    return json({ posts: (await env.DB.prepare("SELECT id, status, publish_at, error FROM social_posts ORDER BY created_at DESC LIMIT 60").all()).results || [] });
  }
  if (url.pathname === "/social/stats" && req.method === "GET") { // live numbers for the posts' text
    // shortcut: counts the papers table (~12k reads), fine once a day from the post job; a stored count if it's ever hot
    const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM papers WHERE published").first<{ n: number }>();
    return json({ papers: r?.n || 0 });
  }
  if (url.pathname === "/social/upload" && req.method === "POST") {
    if (!env.SYNC_KEY || req.headers.get("x-sync-key") !== env.SYNC_KEY) return json({ error: "unauthorized" }, 401);
    if (!env.PAPERS) return json({ error: "no storage" }, 503);
    const b = (await req.json().catch(() => null)) as { id?: string; image?: string; images?: string[]; caption?: string; publish_at?: string } | null;
    if (!b || !ID.test(String(b.id)) || !b.image || !b.caption || !b.publish_at || isNaN(Date.parse(b.publish_at))) return json({ error: "bad request" }, 400);
    const all = Array.isArray(b.images) && b.images.length > 1 ? b.images : [b.image];
    if (all.length > 10 || all.some((x) => typeof x !== "string")) return json({ error: "a carousel takes 2 to 10 pictures" }, 400); // Instagram's limit
    const pics = all.map((x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0)));
    if (pics.some((x) => x.length > 8_000_000)) return json({ error: "picture too big" }, 400); // Instagram's limit
    // the slide count rides on the first picture, so the table needs no new column
    for (let i = pics.length; i >= 1; i--) await env.PAPERS.put(slide(b.id!, i), pics[i - 1], { httpMetadata: { contentType: "image/jpeg" }, customMetadata: i === 1 ? { slides: String(pics.length) } : undefined });
    await env.DB.prepare(TABLE).run();
    await env.DB.prepare("INSERT INTO social_posts (id, caption, publish_at) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET caption = excluded.caption, publish_at = excluded.publish_at, status = 'pending', error = NULL")
      .bind(b.id, String(b.caption).slice(0, 2200), new Date(b.publish_at).toISOString()).run();
    return json({ ok: true, image: `${BASE}/social/${b.id}.jpg`, skip: `${BASE}/social/skip?id=${b.id}&s=${await sig(env.SYNC_KEY, b.id!)}` });
  }
  return json({ error: "not found" }, 404);
}

/** From the cron: the next pending post whose time has come goes to Instagram. */
export async function publishDue(env: SocialEnv) {
  if (!env.IG_ACCESS_TOKEN) return;
  const p = await env.DB.prepare("SELECT id, caption FROM social_posts WHERE status = 'pending' AND publish_at <= ? ORDER BY publish_at LIMIT 1")
    .bind(new Date().toISOString()).first<{ id: string; caption: string }>().catch(() => null);
  if (!p) return;
  await env.DB.prepare("UPDATE social_posts SET status = 'publishing' WHERE id = ? AND status = 'pending'").bind(p.id).run();
  const t = env.IG_ACCESS_TOKEN.trim();
  const call = async (path: string, params: Record<string, string>, method = "POST") => {
    const body = new URLSearchParams({ ...params, access_token: t });
    const r = await fetch(method === "GET" ? `${GRAPH}/${path}?${body}` : `${GRAPH}/${path}`, method === "GET" ? {} : { method, body });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string } };
    if (!r.ok || j.error) throw new Error(j.error?.message || `HTTP ${r.status}`);
    return j;
  };
  const ready = async (id: string) => {
    for (let i = 0; i < 6; i++) { // Instagram fetches the picture first; usually ready in seconds
      const s = await call(id, { fields: "status_code" }, "GET");
      if (s.status_code === "FINISHED") return;
      if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`container ${s.status_code}`);
      await new Promise((res) => setTimeout(res, 3000));
    }
  };
  try {
    const n = Number((await env.PAPERS?.head(slide(p.id, 1)))?.customMetadata?.slides) || 1;
    let c;
    if (p.id.startsWith("story-")) c = await call(`${IG}/media`, { image_url: `${BASE}/social/${p.id}.jpg`, media_type: "STORIES" });
    else if (n > 1) { // a carousel: one container per picture, then the carousel around them
      const kids: string[] = [];
      for (let i = 1; i <= n; i++) { const k = await call(`${IG}/media`, { image_url: `${BASE}/${slide(p.id, i)}`, is_carousel_item: "true" }); await ready(String(k.id)); kids.push(String(k.id)); }
      c = await call(`${IG}/media`, { media_type: "CAROUSEL", children: kids.join(","), caption: p.caption });
    } else c = await call(`${IG}/media`, { image_url: `${BASE}/social/${p.id}.jpg`, caption: p.caption });
    await ready(String(c.id));
    const m = await call(`${IG}/media_publish`, { creation_id: String(c.id) });
    await env.DB.prepare("UPDATE social_posts SET status = 'posted', media_id = ? WHERE id = ?").bind(String(m.id), p.id).run();
  } catch (e) {
    await env.DB.prepare("UPDATE social_posts SET status = 'failed', error = ? WHERE id = ?").bind((e as Error).message.slice(0, 300), p.id).run();
    await ntfy({ headers: { Title: "Instagram post failed", Tags: "warning" }, body: `${p.id}: ${(e as Error).message.slice(0, 200)}` }).catch(() => undefined);
  }
}
