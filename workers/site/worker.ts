// The Cloudflare entry for rewindpyq.com: the OpenNext site, plus the "heavy" routes (paper uploads, Revi on a
// student's own paper, the admin crawler tools) that need MuPDF and sharp. Those can't run on Workers, so they go to a
// small Node container (heavy/Dockerfile: the same Next app) that wakes on demand and sleeps when idle.
// HEAVY_VIA = "container" sends them there; anything else leaves them on the Vercel copy (next.config.mjs rewrites).
import { Container, getContainer } from "@cloudflare/containers";
// @ts-ignore: made by `opennextjs-cloudflare build`
import site from "../../.open-next/worker.js";

type Env = Record<string, unknown> & { HEAVY: DurableObjectNamespace<Heavy>; HEAVY_VIA?: string };
const HEAVY = /^\/api\/(upload|ai\/upload|admin\/bundle|admin\/crawl|admin\/retype|cron\/crawl)(\/|$)/;

export class Heavy extends Container<Env> {
  defaultPort = 3000;
  sleepAfter = "4m"; // idle that long: the container stops, and stops costing
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // the site's own settings and secrets (Supabase, R2, Brevo, Gemini…), so nothing is kept twice
    this.envVars = Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => typeof e[1] === "string"));
  }
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    if (env.HEAVY_VIA === "container" && HEAVY.test(new URL(req.url).pathname)) {
      const r = await getContainer(env.HEAVY, "heavy").fetch(req);
      const out = new Response(r.body, r); out.headers.set("x-served-by", "heavy"); return out;
    }
    return site.fetch(req, env, ctx);
  },
};
