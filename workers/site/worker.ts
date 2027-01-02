// The Cloudflare entry for rewindpyq.com: the OpenNext site, plus the "heavy" routes (paper uploads, Revi on a
// student's own paper, the admin crawler tools) that need MuPDF and sharp. Those can't run on Workers: with
// HEAVY_VIA = "container" they go to the rewind-heavy container (workers/heavy), passing the site's own settings and
// secrets along.
// @ts-ignore: made by `opennextjs-cloudflare build`
import site from "../../.open-next/worker.js";
import { pageKey, pageTtl } from "../../lib/pageCache";
import { strayHit } from "../../lib/strayHits";

type Front = { serve(req: Request, vars: Record<string, string>): Promise<Response> };
type Env = Record<string, unknown> & { HEAVY_APP: Front; HEAVY_VIA?: string; CF_VERSION?: { id: string } };
const HEAVY = /^\/api\/(upload|ai\/upload|admin\/bundle|admin\/crawl|admin\/retype)(\/|$)/;

// a paper card's picture that hasn't been drawn yet: the container draws it now (app/api/thumb-draw) instead of the card
// waiting for the next GitHub run
const THUMB = /^\/api\/thumb\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const strings = (env: Env) => Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => typeof e[1] === "string"));

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    const path = new URL(req.url).pathname, stray = strayHit(req); if (stray) return stray;
    if (env.HEAVY_VIA === "container" && HEAVY.test(path)) {
      const r = await env.HEAVY_APP.serve(req, strings(env));
      const out = new Response(r.body, r); out.headers.set("x-served-by", "heavy"); return out;
    }
    const key = pageKey(req, env), edge = (caches as unknown as { default: Cache }).default;
    if (key) { const hit = await edge.match(key).catch(() => undefined); if (hit) return hit; }
    const res: Response = await site.fetch(req, env, ctx);
    if (key && res.status === 200 && (res.headers.get("content-type") || "").includes("text/html") && !res.headers.has("set-cookie")) {
      const copy = res.clone();
      ctx.waitUntil((async () => {
        const html = await copy.text(), keep = new Response(html, { status: 200, headers: copy.headers });
        keep.headers.set("cache-control", `public, s-maxage=${pageTtl(path, html)}`); await edge.put(key, keep);
      })().catch(() => {}));
    }
    const m = THUMB.exec(path);
    if (m && res.status === 404 && env.HEAVY_VIA === "container" && typeof env.DATA_SYNC_KEY === "string") {
      // a picture the container couldn't draw is remembered, so each view of that card doesn't wake (and pay for) the
      // container again: a day for a paper with no PDF (it never gets one), an hour after a failure
      const tried = new URL(`/__thumb-tried/${m[1]}`, req.url).toString(); // a cache key only, never a real page
      if (await edge.match(tried).catch(() => undefined)) return res;
      let wait = 3600;
      try {
        const draw = new Request(new URL(`/api/thumb-draw/${m[1]}`, req.url), { method: "POST", headers: { "x-sync-key": env.DATA_SYNC_KEY.trim() } });
        const r = await env.HEAVY_APP.serve(draw, strings(env));
        if (r.ok) return new Response(r.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable", "x-served-by": "heavy" } });
        if (r.status === 404) wait = 86400;
      } catch (e) { console.error("thumb draw", (e as Error).message); }
      ctx.waitUntil(edge.put(tried, new Response("", { headers: { "cache-control": `public, s-maxage=${wait}` } })).catch(() => {}));
    }
    return res;
  },
};
