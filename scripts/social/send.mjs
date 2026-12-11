// Posts a picture we made by hand (not drawn by post.mjs) to Instagram, through the same service and the same
// phone notification with a Skip button. Drop files into scripts/social/queue/ and push: the workflow
// (.github/workflows/social-file.yml) runs this, which hands them to the data service to publish.
//
//   queue/post-2026-12-12.jpg   + queue/post-2026-12-12.txt    the caption   → 7:30 pm IST that day
//   queue/story-2026-12-12.jpg  + queue/story-2026-12-12.txt                 → 9 am IST that day
//
// NOW=1 publishes about two minutes from now instead. A name already posted is left alone, so pushing the folder
// again never posts anything twice.
import { readFileSync, readdirSync } from "node:fs";

const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
const KEY = (process.env.DATA_SYNC_KEY || "").trim();
const NTFY = /^[\w-]{8,64}$/.test((process.env.NTFY_TOPIC || "").trim()) ? `https://ntfy.sh/${(process.env.NTFY_TOPIC || "").trim()}` : "";
const HERE = new URL(".", import.meta.url).pathname;
const TYPE = { jpg: "jpeg", jpeg: "jpeg", png: "png" };

/** When a queued name goes out, as the rest of the pipeline counts time: a story at 9 am IST, a post at 7:30 pm IST,
 *  on the day in its name. NOW skips the wait. A day already past publishes straight away rather than never. */
export function whenFor(id, now = Date.now(), atOnce = false) {
  // "post-now-2026-12-12": go out straight away, but keep the date so the name is still its own
  if (atOnce || /-now-/.test(id)) return new Date(now + 2 * 60_000).toISOString();
  const day = /-(\d{4}-\d{2}-\d{2})$/.exec(id)?.[1];
  if (!day) throw new Error(`${id}: the name needs to end in a date, like post-2026-12-12`);
  const d = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`${id}: ${day} is not a date`);
  d.setUTCHours(id.startsWith("story-") ? 3 : 14, id.startsWith("story-") ? 30 : 0, 0, 0);
  return (d.getTime() < now + 60_000 ? new Date(now + 2 * 60_000) : d).toISOString();
}

async function call(path, body) {
  const r = await fetch(`${API}${path}`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": KEY }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(`${path}: ${j.error || r.status}`); return j;
}

async function main() {
  if (!KEY) throw new Error("DATA_SYNC_KEY is not set");
  const dir = `${HERE}queue`;
  const files = readdirSync(dir).filter((f) => TYPE[f.split(".").pop().toLowerCase()]);
  if (!files.length) return console.log("Nothing in the queue.");

  const done = ((await (await fetch(`${API}/social/list`, { headers: { "x-sync-key": KEY } })).json()).posts || [])
    .filter((p) => p.status !== "failed").map((p) => p.id);
  const atOnce = process.env.NOW === "1";

  for (const file of files.sort()) {
    const id = file.replace(/\.[^.]+$/, "");
    if (done.includes(id)) { console.log(`${id}: already posted.`); continue; }
    let caption;
    try { caption = readFileSync(`${dir}/${id}.txt`, "utf8").trim(); }
    catch { console.log(`${id}: no ${id}.txt beside it, skipped.`); continue; }
    if (!caption) { console.log(`${id}: the caption is empty, skipped.`); continue; }

    const when = whenFor(id, Date.now(), atOnce);
    const story = id.startsWith("story-");
    const up = await call("/social/upload", { id, image: readFileSync(`${dir}/${file}`).toString("base64"), caption, publish_at: when });
    const at = new Date(when).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "2-digit" });
    console.log(`${id}: going out ${at} IST.`);
    if (NTFY) await fetch(NTFY, { method: "POST", headers: {
      Title: `Instagram ${story ? "story" : "post"}, ${atOnce ? "going out in ~5 minutes" : at}`,
      Tags: "camera", Attach: up.image, Actions: `view, Skip this ${story ? "story" : "post"}, ${up.skip}`,
    }, body: caption.split("\n")[0] });
  }
}

// run only when called directly, so the tests can import whenFor without posting anything
if (process.argv[1]?.endsWith("send.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
