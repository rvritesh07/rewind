import { SAMPLES, renderEmail } from "@/lib/emailTemplates";

// Every Rewind email with sample details, to look at in a browser: /email-preview lists them, ?e=<name> shows one.
// Only on the preview address (dev-rewind-site…workers.dev) and local builds; rewindpyq.com answers "not found".
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const u = new URL(req.url);
  if ((req.headers.get("host") || u.host).endsWith("rewindpyq.com")) return new Response("Not found", { status: 404 });
  const e = u.searchParams.get("e"), base = u.origin;
  if (e && SAMPLES[e]) return new Response(renderEmail(SAMPLES[e], base), { headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
  const list = Object.entries(SAMPLES).map(([k, v]) => `<li><a href="?e=${k}">${v.subject}</a></li>`).join("");
  return new Response(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rewind emails</title><body style="font:16px/1.7 system-ui;padding:24px;max-width:560px;margin:auto"><h1>Rewind emails</h1><ol>${list}</ol></body>`,
    { headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
}
