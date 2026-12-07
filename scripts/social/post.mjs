// Rewind's Instagram posts. Each post: an AI photo (OpenAI's image model, or Cloudflare FLUX.2 through the data service) in the
// house photo style, chosen by an AI check from a few tries, under one of several layouts in the same brand (so the
// grid never repeats itself), with the text and app pieces set by us, never drawn by the image model.
//   node post.mjs <outDir>                 make the next post of series.json and hand it to the data service, which
//                                          posts it at publish time (PREVIEW=1: make every post, hand nothing over)
//   env: DATA_SYNC_KEY; OPENAI_API_KEY (+ OPENAI_IMAGE_MODEL, OPENAI_IMAGE_QUALITY); ONLY=id,id; PER=tries per post; PW_CHANNEL=chrome (GitHub's runners have Chrome)
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
const KEY = (process.env.DATA_SYNC_KEY || "").trim();
const NTFY = /^[\w-]{8,64}$/.test((process.env.NTFY_TOPIC || "").trim()) ? `https://ntfy.sh/${(process.env.NTFY_TOPIC || "").trim()}` : ""; // a secret (NTFY_TOPIC): its pushes carry Skip / Publish links
const HERE = new URL(".", import.meta.url).pathname;
let SERIES = JSON.parse(readFileSync(`${HERE}series.json`, "utf8"));
const FONT = (pkg, file) => `node_modules/@fontsource/${pkg}/files/${file}.woff2`;

// ---- the photo -------------------------------------------------------------------------------------------------
// The house style, from what makes the big brands' photos feel real (ChatGPT, Claude, Airbnb ads): ordinary people
// caught mid-moment, faces shown but not in close-up, one soft light, a plain background, few props, film colour.
// Where the plain part sits depends on where the layout puts the text.
const ROOM = {
  top: "The plain background (wall, sky or ceiling) fills the top half of the frame; the person is in the lower half.",
  bottom: "The person is in the upper half of the frame; the bottom third is an uncluttered plain foreground (floor, steps, table or bedsheet).",
  middle: "The person is small and low in the frame; a large plain area (sky, wall or darkness) fills the middle and top.",
};
const STYLE = (scene, room) => `Candid 35mm film photograph, Kodak Portra 400, 50mm lens at f/2. ${scene}. Natural, relaxed, genuine expression, face visible but not a close-up: a medium-wide shot, the person turned three-quarters, caught mid-moment. Real skin texture with pores and uneven tone, slightly messy hair, everyday cotton clothes with creases, an ordinary-looking person rather than a model, asymmetrical natural smile, no perfect teeth. One soft natural light source. Simple uncluttered composition with very few objects. ${room} Muted, slightly faded colours, low contrast, soft highlights, lifted shadows, fine natural film grain, a little softness, slightly imperfect framing, like a real photo by a documentary photographer. Not a stock photo, not glossy, no HDR, no oversharpening. No text, letters, logos or watermarks.`;

async function call(path, body) {
  const r = await fetch(`${API}${path}`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": KEY }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(`${path}: ${j.error || r.status}`); return j;
}
// The photo comes from OpenAI's image model when OPENAI_API_KEY is set (a GitHub secret; ~a few cents a photo, paid to
// OpenAI), else, or if OpenAI fails, from Cloudflare FLUX.2 (inside the Workers AI allowance). OpenAI makes 1024x1536
// (its portrait size); the page fills the 1080x1350 frame with it, cropping a little off the top and bottom.
const OPENAI = (process.env.OPENAI_API_KEY || "").trim();
const flux = (prompt) => call("/ai/image", { prompt, width: 1080, height: 1350, model: process.env.IMAGE_MODEL || "@cf/black-forest-labs/flux-2-dev" });
async function openai(prompt) {
  const r = await fetch("https://api.openai.com/v1/images/generations", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${OPENAI}` },
    body: JSON.stringify({ model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.6-flare", prompt, size: "1024x1536", quality: process.env.OPENAI_IMAGE_QUALITY || "medium", output_format: "png", n: 1 }) });
  const j = await r.json().catch(() => ({})); const image = j?.data?.[0]?.b64_json;
  if (!r.ok || !image) throw new Error(`openai: ${j?.error?.message || r.status}`); return { image };
}
const photo = async (prompt) => {
  if (process.env.MOCK_PHOTO) return { image: readFileSync(process.env.MOCK_PHOTO).toString("base64") };
  if (OPENAI) try { return await openai(prompt); } catch (e) { console.log(`${e.message}; using Cloudflare FLUX.2 for this photo`); }
  return flux(prompt);
};

// The check: a vision model scores how real the photo looks and whether the text's area is clear. The best one wins;
// none is used if all of them look fake or have something wrong.
const CHECK = (room) => `You are a strict photo editor. Look at this photo and reply with ONLY JSON: {"real": 0-10, "problems": "", "clear": true}.
- real: how much it looks like a real film photograph of real people (10) rather than an AI image (0). Lower it for waxy or plastic skin, perfect symmetrical faces, extra or broken fingers, melted objects, garbled text, a glossy stock-photo look.
- problems: a few words naming anything wrong, or "".
- clear: true only if this part of the photo is plain enough for big text to sit on it, with no face or head in it: ${room}`;
async function judge(b64, room) {
  try {
    const j = await call("/ai/read", { prompt: CHECK(room), images: [{ mime: "image/png", data: b64 }], max_tokens: 300 });
    const t = String(j.text || ""); const o = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
    return { real: Number(o.real) || 0, clear: o.clear !== false, problems: String(o.problems || "") };
  } catch (e) { return { real: 5, clear: true, problems: `check failed: ${e.message}` }; } // no check: keep the photo usable
}

// ---- the layouts ----------------------------------------------------------------------------------------------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const lines = (s) => esc(s).replaceAll("\n", "<br>");
const MARK = (n = 64) => `<svg viewBox="0 0 36 36" width="${n}" height="${n}"><circle cx="18" cy="18" r="17" fill="#FFD43B"/><path d="M17.5 12 11.5 18l6 6M25.5 12l-6 6 6 6" fill="none" stroke="#16181D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BRAND = (n) => `<div class="brand">${MARK(n)}<span>rewind<i>.</i></span></div>`;
const ICON = {
  arrow: `<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
  check: `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`,
  search: `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  doc: `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
};
function card(c) {
  if (!c) return "";
  if (c.kind === "search") return `<div class="card search"><span>${esc(c.text)}</span><i class="go">${ICON.arrow}</i></div>`;
  if (c.kind === "stat") return `<div class="card stat"><b>${esc(c.big)}</b><small>${esc(c.sub)}</small></div>`;
  if (c.kind === "list") return `<div class="card list">${c.rows.map(([s, d, y]) => `<div class="row"><div><b>${esc(s)}</b><small>${esc(d)}</small></div><em>${esc(y)}</em></div>`).join("")}</div>`;
  if (c.kind === "agent") return `<div class="glass agent"><b>${esc(c.title)}</b>${c.steps.map((s, i) => `<div class="step${i === c.steps.length - 1 ? " dim" : ""}">${[ICON.search, ICON.doc, ICON.bell][i] || ICON.doc}<span>${esc(s)}</span></div>`).join("")}</div>`;
  if (c.kind === "chat") return `<div class="chat"><div class="q">${esc(c.q)}</div><div class="a"><span class="av">${MARK(44)}</span><span>${esc(c.a)}</span></div></div>`;
  return `<div class="card found"><span class="dot${c.plus ? " plus" : ""}">${c.plus ? ICON.plus : ICON.check}</span><div><b>${esc(c.title)}</b><small>${esc(c.sub)}</small></div></div>`;
}
// where each layout puts its text, so the photo leaves that part plain
const ROOM_OF = { stack: "top", chip: "top", agent: "top", bottom: "bottom", center: "middle", serif: "middle" };
function layout(b) {
  const h = `<h1>${lines(b.light)}<b>${lines(b.bold)}</b></h1>`;
  switch (b.layout) {
    case "bottom": return `<div class="c" style="justify-content:flex-start">${BRAND(60)}<div style="margin-top:auto">${card(b.card)}${h}<div class="foot">rewindpyq.com</div></div></div>`;
    case "center": return `<div class="c center">${BRAND(56)}<h1 class="big">${lines(b.light)}<br>${lines(b.bold)}</h1><div class="foot">rewindpyq.com</div></div>`;
    case "serif": return `<div class="c serif"><h1>${lines(b.light)}<br>${lines(b.bold)}</h1><div class="lock">${MARK(58)}<span>rewind<i>.</i></span></div></div>`;
    case "chip": return `<div class="c">${BRAND(56)}<div class="chips">${b.chips.map((x, i) => `<span${i === 0 ? ' class="on"' : ""}>${esc(x)}</span>`).join("")}</div>${h}${card(b.card)}<div class="foot">rewindpyq.com</div></div>`;
    default: return `<div class="c">${BRAND(64)}${h}${card(b.card)}<div class="foot">rewindpyq.com</div></div>`; // stack, agent
  }
}
// the shade sits only where the text is
const SHADE = {
  top: "linear-gradient(180deg,rgba(10,10,10,.34) 0%,rgba(10,10,10,.12) 34%,rgba(10,10,10,0) 52%)",
  bottom: "linear-gradient(0deg,rgba(10,10,10,.5) 0%,rgba(10,10,10,.18) 34%,rgba(10,10,10,0) 55%),linear-gradient(180deg,rgba(10,10,10,.25) 0%,rgba(10,10,10,0) 14%)",
  middle: "radial-gradient(ellipse at 50% 42%,rgba(10,10,10,.30) 0%,rgba(10,10,10,.06) 60%,rgba(10,10,10,0) 80%)",
};
const page = (b, img) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:B;font-weight:500;src:url(${FONT("bricolage-grotesque", "bricolage-grotesque-latin-500-normal")})}
@font-face{font-family:B;font-weight:700;src:url(${FONT("bricolage-grotesque", "bricolage-grotesque-latin-700-normal")})}
@font-face{font-family:S;font-weight:400;src:url(${FONT("instrument-serif", "instrument-serif-latin-400-normal")})}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;font-family:B,sans-serif;color:#fff}
.p{position:relative;width:1080px;height:1350px;overflow:hidden;background:#0D1224}
.ph{position:absolute;inset:0;background:url(data:image/png;base64,${img}) center/cover;filter:saturate(.86) contrast(.93) brightness(1.02) blur(.35px)}
.p:before{content:"";position:absolute;inset:0;z-index:1;background:${SHADE[ROOM_OF[b.layout] || "top"]}}
.p:after{content:"";position:absolute;inset:0;z-index:2;opacity:.24;mix-blend-mode:overlay;background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
.c{position:absolute;inset:0;z-index:3;padding:96px 92px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:16px;font-weight:700;font-size:38px;letter-spacing:-.03em}.brand i,.lock i{font-style:normal;color:#F2685B}
h1{margin-top:60px;font-size:82px;line-height:1.04;letter-spacing:-.035em;font-weight:500;text-shadow:0 2px 30px rgba(0,0,0,.22)}h1 b{display:block;font-weight:700}
.card{margin-top:48px;align-self:flex-start;background:rgba(255,255,255,.9);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);color:#141B34;border-radius:30px;box-shadow:0 24px 60px -20px rgba(0,0,0,.45)}
.search{display:flex;align-items:center;gap:40px;padding:22px 22px 22px 36px;font-size:36px;font-weight:500}.go{width:68px;height:68px;border-radius:50%;background:#141B34;color:#fff;display:grid;place-items:center}
.list{padding:14px 30px;width:640px}.row{display:flex;justify-content:space-between;align-items:center;padding:18px 0;border-bottom:1px solid #E4E1D8}.row:last-child{border:0}
.row b{display:block;font-size:32px;font-weight:700}.row small,.found small,.stat small{font-size:25px;color:#545C73}.row em{font-style:normal;font-size:26px;font-weight:700;background:#FFF4C7;padding:8px 18px;border-radius:999px}
.found{display:flex;align-items:center;gap:24px;padding:28px 40px 28px 28px}.dot{width:64px;height:64px;border-radius:50%;background:#1E8A4C;color:#fff;display:grid;place-items:center}.dot.plus{background:#141B34}.found b{display:block;font-size:34px;font-weight:700}
.stat{padding:30px 40px}.stat b{display:block;font-size:72px;font-weight:700;letter-spacing:-.03em;line-height:1}.stat small{display:block;margin-top:8px}
.glass{margin-top:48px;align-self:flex-start;background:rgba(16,20,34,.42);-webkit-backdrop-filter:blur(26px);backdrop-filter:blur(26px);border-radius:34px;padding:34px 40px;min-width:600px}
.agent b{display:block;font-size:32px;font-weight:500;margin-bottom:10px}.step{display:flex;align-items:center;gap:20px;font-size:32px;margin-top:20px}.step.dim{opacity:.62}
.chips{margin-top:52px;align-self:flex-start;display:flex;gap:4px;padding:6px;border-radius:999px;background:rgba(255,255,255,.22);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px)}
.chips span{padding:14px 30px;border-radius:999px;font-size:28px;font-weight:500;color:rgba(255,255,255,.8)}.chips .on{background:#fff;color:#141B34}
.chip h1,.c > .chips + h1{margin-top:40px}
.chat{margin-top:48px;align-self:flex-start;display:flex;flex-direction:column;gap:16px;max-width:760px}
.chat .q{align-self:flex-end;background:#fff;color:#141B34;font-size:32px;padding:22px 32px;border-radius:30px 30px 8px 30px}
.chat .a{display:flex;gap:16px;align-items:flex-end}.chat .a > span:last-child{background:rgba(16,20,34,.45);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);font-size:30px;padding:22px 30px;border-radius:30px 30px 30px 8px}
.foot{margin-top:auto;font-size:34px;font-weight:500;opacity:.95;text-shadow:0 1px 14px rgba(0,0,0,.45)}
.c > div[style] .foot{margin-top:40px}.c > div[style] h1{margin-top:44px}
.center{align-items:center;text-align:center}.center h1.big{margin-top:auto;font-size:104px;font-weight:700;line-height:1;letter-spacing:-.045em}.center .foot{margin-top:auto}
.serif{align-items:center;justify-content:center;text-align:center}.serif h1{margin-top:180px;font-family:S,serif;font-weight:400;font-size:92px;line-height:1.05;letter-spacing:-.01em}
.lock{margin-top:56px;display:flex;align-items:center;gap:16px;font-weight:700;font-size:44px;letter-spacing:-.03em}
</style></head><body><div class="p"><div class="ph"></div>${layout(b)}</div></body></html>`;

// ---- making a post --------------------------------------------------------------------------------------------
async function make(b, out, pg) {
  const room = ROOM[ROOM_OF[b.layout] || "top"]; const tries = Number(process.env.PER) || 3; const shots = [];
  for (let k = 1; k <= tries; k++) {
    try {
      const { image } = await photo(STYLE(b.scene, room));
      const v = process.env.MOCK_PHOTO ? { real: 9, clear: true, problems: "" } : await judge(image, room); shots.push({ image, ...v, k });
      console.log(`${b.id} photo ${k}: real ${v.real}/10${v.clear ? "" : ", text area busy"}${v.problems ? ` (${v.problems})` : ""}`);
    } catch (e) { console.log(`${b.id} photo ${k} failed: ${e.message}`); }
  }
  const best = shots.filter((s) => s.clear && s.real >= 6).sort((x, y) => y.real - x.real)[0];
  if (!best) { console.log(`${b.id}: no photo good enough, nothing made`); return null; }
  writeFileSync(`${HERE}.post.html`, page(b, best.image)); // next to node_modules, so the font paths resolve
  await pg.goto(`file://${HERE}.post.html`, { waitUntil: "load" }); await pg.evaluate(() => document.fonts.ready);
  const file = `${out}/${b.id}.jpg`; await pg.screenshot({ path: file, type: "jpeg", quality: 90 });
  console.log(`${b.id}: made with photo ${best.k}`); return file;
}

// 7:30 pm in India, the evening after the post is made (the job runs at 6:15 pm)
// NOW=1 (run by hand): a couple of minutes from now, just time enough for the Skip button
const publishAt = () => process.env.NOW === "1" ? new Date(Date.now() + 2 * 60_000).toISOString() : publishAtEvening();
const publishAtEvening = () => { const d = new Date(); d.setUTCHours(14, 0, 0, 0); if (d.getTime() < Date.now() + 30 * 60_000) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString(); };

async function main() {
  // live numbers from Rewind (never hard-coded): {papers} in a post's text becomes e.g. "12,000+"
  const live = await (await fetch(`${API}/social/stats`)).json();
  if (!(live.papers > 0)) throw new Error("couldn't read the live paper count");
  const fill = (v) => typeof v === "string" ? v.replaceAll("{papers}", `${(Math.floor(live.papers / 1000) * 1000).toLocaleString("en-IN")}+`)
    : Array.isArray(v) ? v.map(fill) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v;
  SERIES = fill(SERIES);
  const out = process.argv[2] || "."; const preview = !!process.env.PREVIEW;
  const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
  let todo = SERIES.filter((b) => !only || only.includes(b.id) || only.includes(b.id.replace(/^launch-\d+-/, "")));
  if (!preview) { // the next post of the series that hasn't been made yet
    const done = new Set(((await (await fetch(`${API}/social/list`, { headers: { "x-sync-key": KEY } })).json()).posts || []).filter((p) => p.status !== "failed").map((p) => p.id));
    todo = todo.filter((b) => !done.has(b.id)).slice(0, 1);
    if (!todo.length) { console.log("The launch series is all made. Nothing to do."); return; }
  }
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const pg = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  for (const b of todo) {
    const file = await make(b, out, pg); if (!file || preview) continue;
    const caption = `${b.caption}\n\n(Photo: AI-generated)`; const when = publishAt();
    const up = await call("/social/upload", { id: b.id, image: readFileSync(file).toString("base64"), caption, publish_at: when });
    // the heads-up on Ritesh's phone: the picture, the time, and a Skip button
    if (NTFY) await fetch(NTFY, { method: "POST", headers: { Title: process.env.NOW === "1" ? "Instagram post going out in ~5 minutes" : "Today's Instagram post (7:30 pm)", Tags: "camera", Attach: up.image, Actions: `view, Skip this post, ${up.skip}` }, body: b.caption.split("\n")[0] });
    console.log(`${b.id}: handed over, goes out at ${when}`);
  }
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
