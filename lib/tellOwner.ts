import "server-only";
import { tooMany } from "./auth";

/** A word on Ritesh's phone (ntfy), about the blog: at most 20 an hour. The topic is a secret: anyone who knows it can read the pushes. */
export async function tellOwner(m: { title: string; body: string; url: string; tag?: string }) {
  const topic = (process.env.NTFY_TOPIC || "").trim(); if (!/^[\w-]{8,64}$/.test(topic) || (await tooMany(["cm:push"], 20))) return;
  await fetch(`https://ntfy.sh/${topic}`, { method: "POST", headers: { Title: m.title, Tags: m.tag || "speech_balloon", Click: m.url }, body: m.body, signal: AbortSignal.timeout(5000) }).catch(() => {});
}
