// rewind-heavy: the Node container for Rewind's heavy routes (paper uploads, Revi on a student's own paper, the
// admin crawler tools), which need MuPDF and sharp and so can't run on Workers. The site (workers/site/worker.ts)
// hands each such request here with its own settings, so the container uses the site's secrets and none are kept
// twice. Woken on demand, asleep after 1 idle minute: memory is billed by the second for as long as it is awake,
// busy or not. Deployed by site-cf.yml (rewind-heavy) and site-preview.yml (rewind-heavy-dev, for the preview).
import { Container, getContainer, getRandom } from "@cloudflare/containers";
import { WorkerEntrypoint } from "cloudflare:workers";

type Env = { HEAVY: DurableObjectNamespace<Heavy> };
const COPIES = 4; // = max_instances in wrangler.jsonc

export class Heavy extends Container<Env> {
  defaultPort = 3000;
  sleepAfter = "1m";
  async serve(req: Request, vars: Record<string, string>) {
    this.envVars = vars; // used when the container starts
    return this.containerFetch(req);
  }
}

export class Front extends WorkerEntrypoint<Env> {
  serve(req: Request, vars: Record<string, string>) {
    // uploads and admin batches spread over the copies (on one copy a batch of papers queued behind each other); the
    // small jobs (a card picture, Revi reading a paper) all go to the first copy, so they keep one copy awake, not four
    const spread = /^\/api\/(upload|ai\/upload|admin)\//.test(new URL(req.url).pathname + "/");
    const c = spread ? getRandom(this.env.HEAVY, COPIES) : Promise.resolve(getContainer(this.env.HEAVY, "instance-0"));
    return c.then((x) => x.serve(req, vars));
  }
}

// not reachable from the internet: only the site calls it, through its service binding
export default { fetch: () => new Response("Not found", { status: 404 }) };
