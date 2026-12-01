// The Cloudflare entry for rewindpyq.com: the OpenNext site, plus the "heavy" routes (paper uploads, Revi on a
// student's own paper, the admin crawler tools) that need MuPDF and sharp. Those can't run on Workers: with
// HEAVY_VIA = "container" they go to the rewind-heavy container (workers/heavy), passing the site's own settings and
// secrets along; anything else leaves them on the Vercel copy (next.config.mjs rewrites).
// @ts-ignore: made by `opennextjs-cloudflare build`
import site from "../../.open-next/worker.js";

type Front = { serve(req: Request, vars: Record<string, string>): Promise<Response> };
type Env = Record<string, unknown> & { HEAVY_APP: Front; HEAVY_VIA?: string };
const HEAVY = /^\/api\/(upload|ai\/upload|admin\/bundle|admin\/crawl|admin\/retype|cron\/crawl)(\/|$)/;

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    if (env.HEAVY_VIA === "container" && HEAVY.test(new URL(req.url).pathname)) {
      const vars = Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => typeof e[1] === "string"));
      const r = await env.HEAVY_APP.serve(req, vars);
      const out = new Response(r.body, r); out.headers.set("x-served-by", "heavy"); return out;
    }
    return site.fetch(req, env, ctx);
  },
};
