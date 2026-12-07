import { NextResponse } from "next/server";
import { userOf } from "@/lib/aiServer";
import { rateHit } from "@/lib/limits";

// Revi's mic: a short voice clip from a signed-in student → text, by Cloudflare's Whisper (whisper-large-v3-turbo,
// ~47 neurons an audio minute; it hears Hindi, English and both mixed). Workers AI is free only up to 10,000 neurons a
// day for the whole account (then $0.011 per 1,000), so clips are short and counted: 20 seconds each at most (the
// browser stops there), 30 an hour and 100 a day per student, 300 a day for the whole site. That is at most 100 audio
// minutes, ~4,700 neurons, a day; real clips are a few seconds. Counters reset at 00:00 UTC, like Cloudflare's.
export const dynamic = "force-dynamic";
const MAX_BYTES = 400_000; // 20 seconds at the 32 kbps the browser records at is ~80 KB
const SITE_DAY = 300;
type Ai = { run(model: string, input: Record<string, unknown>): Promise<unknown> };
const aiOf = () => (globalThis as unknown as Record<symbol, { env?: { AI?: Ai } } | undefined>)[Symbol.for("__cloudflare-context__")]?.env?.AI;
const no = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  const uid = await userOf(req); if (!uid) return no("signin", 401);
  const ai = aiOf(); if (!ai) return no("off", 503);
  const audio = new Uint8Array(await req.arrayBuffer());
  if (audio.length < 1000) return no("empty", 400);
  if (audio.length > MAX_BYTES) return no("long", 413);
  // fail closed: if the counters can't be read, nothing runs (an uncounted clip could cost money)
  const ok = await (async () => (await rateHit([`hear:h:${uid}`], 3600, 30)) && (await rateHit([`hear:d:${uid}`], 86400, 100)) && (await rateHit(["hear:all"], 86400, SITE_DAY)))().catch(() => false);
  if (!ok) return no("limit", 429);
  try {
    const r = (await ai.run("@cf/openai/whisper-large-v3-turbo", { audio: Buffer.from(audio).toString("base64"), vad_filter: true })) as { text?: string };
    const text = String(r?.text || "").replace(/\s+/g, " ").trim().slice(0, 500);
    return text ? NextResponse.json({ text }, { headers: { "cache-control": "no-store" } }) : no("empty", 422);
  } catch (e) { console.error("hear", (e as Error).message); return no("fail", 502); }
}
