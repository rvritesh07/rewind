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
// What the student is almost certainly talking about, written the way they speak. Whisper carries on in the style of
// this prompt, so a Hinglish sample keeps Hinglish as Hinglish in English letters ("Q4 solve karke batao") instead of
// quietly translating it into English, which is what a plain English prompt made it do. task: never translate.
const CONTEXT = {
  en: "Yaar, is question ka answer samajh nahi aa raha. Can you explain half-life with an example? Physics ke Q4 ko solve karke batao. Thoda simple words mein samjhao please. BCA semester 4 ke previous year papers chahiye. CBSE, ICSE, JAC, GATE, UPSC, SSC, NEET, JEE, IGNOU, VIT.",
  hi: "भारत का एक छात्र परीक्षा के प्रश्न पत्र के बारे में पूछ रहा है: भौतिकी, रसायन, जीवविज्ञान, गणित, अर्थशास्त्र, इतिहास, राजनीति विज्ञान जैसे विषय; CBSE, ICSE, JAC, GATE, UPSC, SSC, NEET, JEE, IGNOU जैसे बोर्ड और परीक्षाएँ; और प्रश्न संख्या जैसे Q4, Q12।",
};
type Hear = (ai: Ai, audio: Uint8Array, type: string, lang: "en" | "hi") => Promise<string | undefined>;
const HEARS: [string, Hear][] = [
  ["@cf/openai/whisper-large-v3-turbo", async (ai, a, _t, lang) => ((await ai.run("@cf/openai/whisper-large-v3-turbo",
    // language: a 5-second clip is too short to guess it from, and a wrong guess garbles the whole line
    { audio: Buffer.from(a).toString("base64"), vad_filter: true, task: "transcribe", language: lang, initial_prompt: CONTEXT[lang], condition_on_previous_text: false })) as { text?: string })?.text],
  ["@cf/openai/whisper", async (ai, a) => ((await ai.run("@cf/openai/whisper", { audio: [...a] })) as { text?: string })?.text],
  ["@cf/deepgram/nova-3", async (ai, a, type) => ((await ai.run("@cf/deepgram/nova-3", { audio: { body: new Response(a).body, contentType: type }, detect_language: true, smart_format: true })) as
    { results?: { channels?: { alternatives?: { transcript?: string }[] }[] } })?.results?.channels?.[0]?.alternatives?.[0]?.transcript],
];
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
  // a model that errors (down, overloaded) hands the clip to the next. The free 10,000 neurons are one pool for the
  // whole account, not one per model, so this is for outages, not for more free minutes; Deepgram costs ~10x Whisper
  // a minute, but only runs when both Whispers fail, and still under the counts above. (Deepgram Flux is left out:
  // it only takes a live WebSocket stream, not a recorded clip.)
  const type = req.headers.get("content-type") || "audio/webm";
  const lang = new URL(req.url).searchParams.get("lang") === "hi" ? "hi" : "en";
  for (const [model, run] of HEARS) {
    try {
      const text = String((await run(ai, audio, type, lang)) || "").replace(/\s+/g, " ").trim().slice(0, 500);
      return text ? NextResponse.json({ text }, { headers: { "cache-control": "no-store" } }) : no("empty", 422); // silence: no point asking the next
    } catch (e) { console.error("hear", model, (e as Error).message); }
  }
  return no("fail", 502);
}
