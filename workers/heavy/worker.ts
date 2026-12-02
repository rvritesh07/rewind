// rewind-heavy: the Node container for Rewind's heavy routes (paper uploads, Revi on a student's own paper, the
// admin crawler tools), which need MuPDF and sharp and so can't run on Workers. The site (workers/site/worker.ts)
// hands each such request here with its own settings, so the container uses the site's secrets and none are kept
// twice. Woken on demand, asleep after 4 idle minutes. Deployed by site-cf.yml (rewind-heavy) and site-preview.yml
// (rewind-heavy-dev, for the preview address).
import { Container, getRandom } from "@cloudflare/containers";
import { WorkerEntrypoint } from "cloudflare:workers";

type Env = { HEAVY: DurableObjectNamespace<Heavy> };
const COPIES = 4; // = max_instances in wrangler.jsonc

export class Heavy extends Container<Env> {
  defaultPort = 3000;
  sleepAfter = "4m";
  async serve(req: Request, vars: Record<string, string>) {
    this.envVars = vars; // used when the container starts
    return this.containerFetch(req);
  }
}

export class Front extends WorkerEntrypoint<Env> {
  serve(req: Request, vars: Record<string, string>) {
    // spread over the copies: one copy handled every upload in turn, so a batch of papers queued behind each other
    return getRandom(this.env.HEAVY, COPIES).then((c) => c.serve(req, vars));
  }
}

// not reachable from the internet: only the site calls it, through its service binding
export default { fetch: () => new Response("Not found", { status: 404 }) };
