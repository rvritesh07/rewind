// Rewind's Instagram posts: an AI photo (Cloudflare FLUX.2 through the data service, POST /ai/image) under a fixed
// layout: the « mark and "rewind", a two-part headline, one real piece of the app, and the site's address. The text is
// set by us, never drawn by the image model, so it is always sharp and spelled right.
//   node scripts/social/post.mjs <outDir> [briefs.json]   (DATA_SYNC_KEY; Playwright's Chromium installed)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { chromium } from "playwright";

const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
const KEY = (process.env.DATA_SYNC_KEY || "").trim();
const FONT = (w) => `node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-${w}-normal.woff2`;

// the house photo style: every scene is written into it, so all posts look like one family
// the house photo style, from what makes the big brands' photos feel real (ChatGPT, Claude, Airbnb ads): one person (or
// two), a natural expression with the face shown, one simple light source, a plain background (wall, sky, ceiling)
// filling the top, few props, real film colour (lifted blacks, soft highlights, grain), framing a little imperfect
export const STYLE = (scene) => `Candid 35mm film photograph, Kodak Portra 400, 50mm lens at f/2. ${scene}. Natural, relaxed, genuine expression, face visible but not a close-up: a medium-wide shot, the person turned three-quarters, caught mid-moment. Real skin texture with pores and uneven tone, slightly messy hair, everyday cotton clothes with creases, an ordinary-looking person rather than a model, asymmetrical natural smile, no perfect teeth. One soft natural light source. Simple uncluttered composition with very few objects; the background is plain (bare wall, sky or ceiling) and fills the top half of the frame; the person is in the lower half. Muted, slightly faded colours, low contrast, soft highlights, lifted shadows, fine natural film grain, a little softness, slightly imperfect framing, like a real photo by a documentary photographer. Not a stock photo, not glossy, no HDR, no oversharpening. No text, letters, logos or watermarks.`;

// the launch series: Rewind is new, so the first posts introduce it (what it is, that it's free, that students shape it)
const BRIEFS = [
  { id: "meet", scene: "An ordinary young Indian woman college student in a simple kurta, smiling to herself as she reads a printed question paper, sitting low on a narrow hostel bed by an open window, a wide shot from across the small room so she fills only the bottom third of the frame and her head is well below the middle, warm late-afternoon light coming in from the side, a large plain, slightly stained pale-green wall filling everything above her",
    light: "Meet Rewind.", bold: "Every PYQ paper,\nin one place.", card: { kind: "search", text: "Search any subject or paper code" } },
  { id: "free", scene: "Two ordinary Indian college friends in plain shirts sitting on worn stone steps, one pointing at a printed paper, the other leaning in and grinning, seen from the side a few steps away, warm golden-hour sun, a plain sunlit wall behind them filling the top half, framed from a few steps away so their heads sit below the middle of the frame",
    light: "Free to read.", bold: "Built by students,\nfor students.", card: { kind: "stat", big: "11,000+", sub: "question papers · boards · universities · govt jobs" }, cardAt: "bottom" },
  { id: "ask", scene: "A young Indian man at a roadside chai stall at dusk, mid-laugh while talking to a friend just out of frame, holding a small clay kulhad, a warm bulb lighting his face, a deep blue evening sky filling the top half of the frame",
    light: "Paper not here yet?", bold: "Tell us. We'll find it.", card: { kind: "found", title: "Request a paper", sub: "We'll tell you when it's added", plus: true } },
];

async function photo(prompt) {
  if (process.env.MOCK_PHOTO) return { b64: readFileSync(process.env.MOCK_PHOTO).toString("base64"), model: "mock" }; // layout checks without the image model
  const r = await fetch(`${API}/ai/image`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": KEY }, body: JSON.stringify({ prompt, width: 1080, height: 1350, model: process.env.IMAGE_MODEL || "@cf/black-forest-labs/flux-2-dev" }) });
  const j = await r.json().catch(() => ({}));
  if (!j.image) throw new Error(`image: ${j.error || r.status}`);
  return { b64: j.image, model: j.model };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const MARK = `<svg viewBox="0 0 36 36" width="64" height="64"><circle cx="18" cy="18" r="17" fill="#FFD43B"/><path d="M17.5 12 11.5 18l6 6M25.5 12l-6 6 6 6" fill="none" stroke="#16181D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function card(c) {
  if (c.kind === "search") return `<div class="card search"><span>${esc(c.text)}</span><i><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></i></div>`;
  if (c.kind === "papers") return `<div class="card list">${c.rows.map(([s, d, y]) => `<div class="row"><div><b>${esc(s)}</b><small>${esc(d)}</small></div><em>${esc(y)}</em></div>`).join("")}</div>`;
  if (c.kind === "stat") return `<div class="card stat"><b>${esc(c.big)}</b><small>${esc(c.sub)}</small></div>`;
  return `<div class="card found"><span class="dot${c.plus ? " plus" : ""}"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${c.plus ? "M12 5v14M5 12h14" : "m5 12.5 4.5 4.5L19 7.5"}"/></svg></span><div><b>${esc(c.title)}</b><small>${esc(c.sub)}</small></div></div>`;
}
const page = (b, img) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:B;font-weight:500;src:url(${FONT(500)})}@font-face{font-family:B;font-weight:700;src:url(${FONT(700)})}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;font-family:B,sans-serif;color:#fff}
.p{position:relative;width:1080px;height:1350px;overflow:hidden;background:#0D1224}
.ph{position:absolute;inset:0;background:url(data:image/png;base64,${img}) center/cover;filter:saturate(.86) contrast(.93) brightness(1.02) blur(.35px)}
.p:before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgba(10,10,10,.30) 0%,rgba(10,10,10,.10) 34%,rgba(10,10,10,0) 50%)}
.p:after{content:"";position:absolute;inset:0;z-index:2;opacity:.24;mix-blend-mode:overlay;background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
.c{z-index:3}
.c{position:absolute;inset:0;padding:96px 92px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:18px;font-weight:700;font-size:40px;letter-spacing:-.03em}.brand i{font-style:normal;color:#F2685B}
h1{margin-top:64px;font-size:84px;line-height:1.04;letter-spacing:-.035em;font-weight:500;text-shadow:0 2px 30px rgba(0,0,0,.25)}h1 b{display:block;font-weight:700}
.card{margin-top:52px;align-self:flex-start;background:rgba(255,255,255,.9);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);color:#141B34;border-radius:30px;box-shadow:0 24px 60px -20px rgba(0,0,0,.45)}
.search{display:flex;align-items:center;gap:40px;padding:22px 22px 22px 36px;font-size:36px;font-weight:500}.search i{font-style:normal;width:68px;height:68px;border-radius:50%;background:#141B34;color:#fff;display:grid;place-items:center;font-size:34px}
.list{padding:14px 30px;width:620px}.row{display:flex;justify-content:space-between;align-items:center;padding:18px 0;border-bottom:1px solid #E4E1D8}.row:last-child{border:0}
.row b{display:block;font-size:32px;font-weight:700}.row small{font-size:24px;color:#545C73}.row em{font-style:normal;font-size:28px;font-weight:700;background:#FFF4C7;padding:8px 18px;border-radius:999px}
.found{display:flex;align-items:center;gap:24px;padding:28px 40px 28px 28px}.found .dot{width:64px;height:64px;border-radius:50%;background:#1E8A4C;color:#fff;display:grid;place-items:center;font-size:34px;font-weight:700}
.found .dot.plus{background:#141B34}.stat{padding:30px 40px}.stat b{display:block;font-size:72px;font-weight:700;letter-spacing:-.03em;line-height:1}.stat small{display:block;margin-top:8px;font-size:26px;color:#545C73}
.found b{display:block;font-size:34px;font-weight:700}.found small{font-size:26px;color:#545C73}
.foot .card{margin:0 0 36px}.foot{margin-top:auto;display:flex;flex-direction:column;align-items:flex-start;font-size:34px;font-weight:500;opacity:.95}
</style></head><body><div class="p"><div class="ph"></div><div class="c">
<div class="brand">${MARK}<span>rewind<i>.</i></span></div>
<h1>${esc(b.light).replaceAll("\n", "<br>")}<b>${esc(b.bold).replaceAll("\n", "<br>")}</b></h1>${b.cardAt === "bottom" ? "" : card(b.card)}
<div class="foot">${b.cardAt === "bottom" ? card(b.card) : ""}rewindpyq.com</div></div></div></body></html>`;

async function main() {
  const out = process.argv[2] || "."; const briefs = process.argv[3] && existsSync(process.argv[3]) ? JSON.parse(readFileSync(process.argv[3], "utf8")) : BRIEFS;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}); const pg = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  for (const b of briefs.filter((x) => !process.env.ONLY || process.env.ONLY.split(",").includes(x.id))) {
    for (let k = 1; k <= (Number(process.env.PER) || 2); k++) { // photos per post, to choose from
      try {
        const { b64, model } = await photo(STYLE(b.scene));
        writeFileSync(`${out}/${b.id}-${k}-photo.png`, Buffer.from(b64, "base64"));
        writeFileSync(`${process.cwd()}/.post.html`, page(b, b64)); // next to node_modules, so the font paths resolve
        await pg.goto(`file://${process.cwd()}/.post.html`, { waitUntil: "load" });
        await pg.evaluate(() => document.fonts.ready);
        await pg.screenshot({ path: `${out}/${b.id}-${k}.jpg`, type: "jpeg", quality: 92 });
        console.log(b.id, k, "made with", model);
      } catch (e) { console.log(b.id, k, "failed:", e.message); }
    }
  }
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
