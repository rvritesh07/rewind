// Rewind's Instagram: pictures made by hand, each with its caption beside it, waiting in scripts/social/queue/.
// Every evening (.github/workflows/social.yml) this hands the data service what goes out in the next day, and
// Ritesh's phone gets the picture with a Skip button.
//
//   queue/post-2026-12-31.jpg   + queue/post-2026-12-31.txt    the caption                      → 7:30 pm IST that day
//   queue/story-2026-12-29.jpg  + queue/story-2026-12-29.txt   what it asks (for the DM helper)  → 9 am IST that day
//
// To change a post, replace its file before its day. A name already handed over is left alone.
import { readFileSync, readdirSync } from "node:fs";

const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
const KEY = (process.env.DATA_SYNC_KEY || "").trim();
const NTFY = /^[\w-]{8,64}$/.test((process.env.NTFY_TOPIC || "").trim()) ? `https://ntfy.sh/${(process.env.NTFY_TOPIC || "").trim()}` : "";
const DIR = new URL("queue/", import.meta.url).pathname;
const DAY = 86_400_000;

/** When a queued name goes out: a story at 9 am IST, a post at 7:30 pm IST, on the day in its name; one missed by less
 *  than a day goes out straight away. null: not yet (over a day ahead), or long past, so an old file never posts again. */
export function whenFor(id, now = Date.now()) {
  const day = /^(post|story)-(\d{4}-\d{2}-\d{2})$/.exec(id);
  const t = day ? Date.parse(`${day[2]}T${day[1] === "story" ? "03:30" : "14:00"}:00Z`) : NaN;
  if (Number.isNaN(t)) throw new Error(`${id}: name it like post-2026-12-31 or story-2026-12-31`);
  if (t > now + DAY || t < now - DAY) return null;
  return new Date(Math.max(t, now + 2 * 60_000)).toISOString();
}

async function call(path, body) {
  const r = await fetch(`${API}${path}`, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-sync-key": KEY }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(`${path}: ${j.error || r.status}`); return j;
}
const push = (headers, body) => NTFY && fetch(NTFY, { method: "POST", headers, body });

async function main() {
  if (!KEY) throw new Error("DATA_SYNC_KEY is not set");
  const ids = readdirSync(DIR).filter((f) => f.endsWith(".jpg")).map((f) => f.slice(0, -4)).sort();
  const done = (await call("/social/list")).posts.filter((p) => p.status !== "failed").map((p) => p.id);
  for (const id of ids) {
    const when = whenFor(id); if (!when || done.includes(id)) continue;
    const caption = readFileSync(`${DIR}${id}.txt`, "utf8").trim(), story = id.startsWith("story-");
    const up = await call("/social/upload", { id, image: readFileSync(`${DIR}${id}.jpg`).toString("base64"), caption, publish_at: when });
    const at = new Date(when).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "2-digit" });
    console.log(`${id}: going out ${at} IST.`);
    await push({ Title: `Instagram ${story ? "story" : "post"}, ${at}`, Tags: "camera", Attach: up.image, Actions: `view, Skip this ${story ? "story" : "post"}, ${up.skip}` }, caption.split("\n")[0]);
    const left = ids.filter((x) => x.startsWith("post-") && x > id).length;
    if (!story && (left === 3 || !left)) await push({ Title: left ? "Instagram: 3 posts left" : "Instagram: that was the last post", Tags: "warning" }, "Ask Claude for the next set of posts.");
  }
}

// run only when called directly, so the tests can import whenFor without posting anything
if (process.argv[1]?.endsWith("send.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
