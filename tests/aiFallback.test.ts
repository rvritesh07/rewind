// The paper reader: when Gemini is out of quota, the paper is read on Cloudflare Workers AI instead. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";

test("Gemini out of quota: the paper is read by the Cloudflare fallback", async () => {
  process.env.GEMINI_API_KEY = "test"; process.env.DATA_SYNC_KEY = "test";
  const seen: string[] = [];
  globalThis.fetch = (async (url: string | URL) => {
    const u = String(url); seen.push(u);
    if (u.includes("generativelanguage")) return new Response(JSON.stringify({ error: { message: "Quota exceeded" } }), { status: 429 });
    if (u.endsWith("/ai/read")) return Response.json({ model: "gemma-4", text: 'Here it is: {"isQuestionPaper": true, "sections": [{"questions": [{"n": "1", "text": "What is a tree?", "marks": 2}]}]}' });
    return new Response("", { status: 404 });
  }) as typeof fetch;
  const { readWithAI } = await import("../lib/rebuild/ai");
  const r = await readWithAI({ images: [{ mime: "image/jpeg", data: "AAAA" }], pages: 1 }, 60_000);
  assert.ok(!("error" in r), JSON.stringify(r));
  assert.equal(r.model, "gemma-4");
  assert.equal(r.content.sections[0].questions[0].text, "What is a tree?");
  // the next paper skips Gemini (out of quota for the hour) and goes straight to the fallback
  seen.length = 0;
  await readWithAI({ images: [{ mime: "image/jpeg", data: "AAAA" }], pages: 1 }, 60_000);
  assert.ok(!seen.some((u) => u.includes("generativelanguage")) && seen.some((u) => u.endsWith("/ai/read")));
});
