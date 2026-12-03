// Photos for Rewind's Instagram posts (scripts/social), from Cloudflare's FLUX.2 image models: POST /ai/image
// {prompt, width, height, model?} → {image: base64 JPEG/PNG}. Only our own jobs call it (x-sync-key). A daily cap keeps
// it inside a small budget (the photos are a few a day).
import type { AiEnv } from "./ai";
const DAILY = 60;
const MODELS = ["@cf/black-forest-labs/flux-2-klein-9b", "@cf/black-forest-labs/flux-2-dev", "@cf/black-forest-labs/flux-1-schnell"];

export async function image(env: AiEnv, a: { prompt?: string; width?: number; height?: number; model?: string }) {
  if (!env.AI) throw new Error("no AI binding");
  const prompt = String(a.prompt || "").slice(0, 2000); if (!prompt) throw new Error("no prompt");
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS ai_budget (day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind))").run();
  const n = (await env.DB.prepare("INSERT INTO ai_budget (day, kind, n) VALUES (?, 'image', 1) ON CONFLICT (day, kind) DO UPDATE SET n = n + 1 RETURNING n").bind(new Date().toISOString().slice(0, 10)).first<{ n: number }>())?.n || 0;
  if (n > DAILY) throw new Error("today's image allowance is used");
  const w = Math.min(1440, Math.max(512, Number(a.width) || 1024)), h = Math.min(1800, Math.max(512, Number(a.height) || 1280));
  const errs: string[] = [];
  for (const m of a.model && MODELS.includes(a.model) ? [a.model] : MODELS) {
    try {
      // FLUX.2 takes a form (multipart); FLUX.1 takes JSON
      let r: unknown;
      if (m.includes("flux-2")) {
        const form = new FormData(); form.append("prompt", prompt); form.append("width", String(w)); form.append("height", String(h));
        const body = new Response(form); const ct = body.headers.get("content-type") || "";
        r = await env.AI.run(m, { multipart: { body: body.body, contentType: ct } });
      } else r = await env.AI.run(m, { prompt, steps: 8 });
      const img = (r as { image?: string }).image;
      if (img) return { image: img, model: m };
      errs.push(`${m}: no image`);
    } catch (e) { errs.push(`${m}: ${(e as Error).message.slice(0, 160)}`); }
  }
  throw new Error(errs.join(" | "));
}
