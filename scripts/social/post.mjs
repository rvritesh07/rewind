// Rewind's daily Instagram post. A week of different kinds (series.json "week", picked by plan.mjs), so the grid never
// repeats itself: a real paper of the day, papers just added, Revi at work, a bold line of type, an app feature, and two
// AI photos (Cloudflare FLUX.2 klein 9B through the data service, POST /ai/image, the best of a few tries by an AI check).
// Papers come live from rewindpyq.com (its sitemap, /api/papers/brief, /api/thumb), so those posts are new every day.
//   node post.mjs <outDir>     make today's post and hand it to the data service, which posts it at publish time
//   env: DATA_SYNC_KEY; PREVIEW=n: make the next n days' posts, hand nothing over; ONLY=kind,kind (with PREVIEW);
//        PER=photo tries; PW_CHANNEL=chrome (GitHub's runners have Chrome); MOCK_PHOTO=file.png (no image calls)
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { plan, istDay, hash } from "./plan.mjs";

const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
const SITE = "https://rewindpyq.com";
const KEY = (process.env.DATA_SYNC_KEY || "").trim();
const NTFY = /^[\w-]{8,64}$/.test((process.env.NTFY_TOPIC || "").trim()) ? `https://ntfy.sh/${(process.env.NTFY_TOPIC || "").trim()}` : ""; // a secret (NTFY_TOPIC): its pushes carry Skip / Publish links
const HERE = new URL(".", import.meta.url).pathname;
const SERIES = JSON.parse(readFileSync(`${HERE}series.json`, "utf8"));
const FONT = (pkg, file) => `node_modules/@fontsource/${pkg}/files/${file}.woff2`;

async function call(path, body) {
  const r = await fetch(`${API}${path}`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": KEY }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(`${path}: ${j.error || r.status}`); return j;
}

// ---- real papers from the site -----------------------------------------------------------------------------------
// Names students know first; a paper of the day from a tiny unknown body interests nobody. Answer keys never.
const KNOWN = /\b(CBSE|ICSE|ISC|UPSC|SSC|NEET|JEE|CUET|GATE|NTA|RRB|IBPS|SBI|CTET|[A-Z]{2,3}PSC|Board)\b/;
let SITEMAP;
async function allPapers() { // [{id, at}] newest first
  SITEMAP ??= fetch(`${SITE}/sitemap.xml`).then((r) => r.text()).then((x) => [...x.matchAll(/\/paper\/([0-9a-f-]{36})<\/loc>\s*<lastmod>([^<]+)/g)]
    .map((m) => ({ id: m[1], at: Date.parse(m[2]) || 0 })).sort((a, b) => b.at - a.at));
  const list = await SITEMAP; if (list.length < 50) throw new Error("couldn't read the papers from the sitemap"); return list;
}
async function brief(ids) {
  const j = await (await fetch(`${SITE}/api/papers/brief?ids=${ids.join(",")}`)).json();
  return (j.papers || []).filter((p) => !/answer|solution|\bkey\b/i.test(p.title)).map((p) => {
    const m = p.title.match(/^(.*?)\s+((?:19|20)\d\d)$/); return { ...p, name: m ? m[1] : p.title, year: m ? m[2] : "" };
  });
}
async function thumb(id) {
  const r = await fetch(`${SITE}/api/thumb/${id}`); if (!r.ok) return null;
  return `data:image/jpeg;base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
}
// n papers with a picture, from `from` (a list of ids) in order; well-known names first when `known`
async function papers(from, n, known = true, distinct = true) {
  const out = [], seen = new Set(), key = (p) => distinct ? p.sub.split(" · ")[0] : p.id;
  for (let i = 0; i < from.length && out.length < n && i < 240; i += 12) {
    for (const p of await brief(from.slice(i, i + 12))) {
      if (out.length >= n || (known && !KNOWN.test(p.sub)) || seen.has(key(p))) continue;
      const pic = await thumb(p.id); if (pic) { out.push({ ...p, pic }); seen.add(key(p)); }
    }
  }
  if (out.length < n && known) return papers(from, n, false, distinct);
  if (out.length < n && distinct) return papers(from, n, false, false);
  if (out.length < n) throw new Error("not enough papers with a picture"); return out;
}
const fromDay = async (day, salt) => { const l = await allPapers(); const s = hash(day + salt) % l.length; return [...l.slice(s), ...l.slice(0, s)].map((p) => p.id); };

// ---- the AI photo (two days a week) ------------------------------------------------------------------------------
// The house style, from what makes the big brands' photos feel real: ordinary people caught mid-moment, faces shown but
// not in close-up, one soft light, a plain background, few props, film colour. The plain part sits where the text goes.
const ROOM = {
  top: "The plain background (wall, sky or ceiling) fills the top half of the frame; the person is in the lower half.",
  bottom: "The person is in the upper half of the frame; the bottom third is an uncluttered plain foreground (floor, steps, table or bedsheet).",
  middle: "The person is small and low in the frame; a large plain area (sky, wall or darkness) fills the middle and top.",
};
const STYLE = (scene, room) => `Candid 35mm film photograph, Kodak Portra 400, 50mm lens at f/2. ${scene}. Natural, relaxed, genuine expression, face visible but not a close-up: a medium-wide shot, the person turned three-quarters, caught mid-moment. Real skin texture with pores and uneven tone, slightly messy hair, everyday cotton clothes with creases, an ordinary-looking person rather than a model, asymmetrical natural smile, no perfect teeth. One soft natural light source. Simple uncluttered composition with very few objects. ${room} Muted, slightly faded colours, low contrast, soft highlights, lifted shadows, fine natural film grain, a little softness, slightly imperfect framing, like a real photo by a documentary photographer. Not a stock photo, not glossy, no HDR, no oversharpening. No text, letters, logos or watermarks.`;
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
const ROOM_OF = { stack: "top", chip: "top", agent: "top", bottom: "bottom", center: "middle" };
async function bestPhoto(b, id) {
  if (process.env.MOCK_PHOTO) return readFileSync(process.env.MOCK_PHOTO).toString("base64");
  const room = ROOM[ROOM_OF[b.layout] || "top"]; const shots = [];
  for (let k = 1; k <= (Number(process.env.PER) || 3); k++) {
    try {
      const { image } = await call("/ai/image", { prompt: STYLE(b.scene, room), width: 1080, height: 1350, model: process.env.IMAGE_MODEL }); // none: the data service tries FLUX.2 klein 9B, then dev, then schnell
      const v = await judge(image, room); shots.push({ image, ...v });
      console.log(`${id} photo ${k}: real ${v.real}/10${v.clear ? "" : ", text area busy"}${v.problems ? ` (${v.problems})` : ""}`);
    } catch (e) { console.log(`${id} photo ${k} failed: ${e.message}`); }
  }
  const best = shots.filter((s) => s.clear && s.real >= 6).sort((x, y) => y.real - x.real)[0];
  if (!best) throw new Error("no photo good enough"); return best.image;
}

// ---- the pieces, drawn like the app (rewindpyq.com) ---------------------------------------------------------------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const br = (s) => esc(s).replaceAll("\n", "<br>");
const MARK = (n, ink = "#16181D") => `<svg viewBox="0 0 40 40" width="${n}" height="${n}"><rect x="5.5" y="5.5" width="32" height="32" rx="9" fill="${ink}"/><rect x="2" y="2" width="32" height="32" rx="9" fill="#FFD43B" stroke="#16181D" stroke-width="2.6"/><path d="M17.5 12 11.5 18l6 6M25.5 12l-6 6 6 6" fill="none" stroke="#16181D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const LOGO = (n = 58, ink) => `<div class="logo">${MARK(n, ink)}<span>rewind<i>.</i></span></div>`;
const I = (d, w = 2.4) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  arrow: I(`<path d="M5 12h14M13 6l6 6-6 6"/>`, 2.6), up: I(`<path d="M12 19V5M6 11l6-6 6 6"/>`, 2.8),
  check: I(`<path d="m5 12.5 4.5 4.5L19 7.5"/>`, 3), search: I(`<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>`),
  doc: I(`<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/>`, 2.2), bell: I(`<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>`, 2.2),
  x: I(`<path d="M6 6l12 12M18 6 6 18"/>`), save: I(`<path d="M6 3h12v18l-6-4-6 4z"/>`, 2.2), clock: I(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`, 2.2),
};
// a paper's card, as on the site's home page (.rw-cover); sized by its font-size
const cover = (p, cls = "") => `<div class="cover ${cls}"><div class="cv-top"><span>Question paper</span><span>${esc(p.year)}</span></div><div class="cv-pic"><img src="${p.pic}"></div><div class="cv-t"><b>${esc(p.name)}</b><small>${esc(p.sub)}</small></div></div>`;
const head = (a, b, cls = "") => `<h1 class="${cls}" data-fit>${br(a)}<span class="m">${b ? "<br>" + br(b) : ""}</span></h1>`;
const search = (t) => `<div class="sbar"><span class="q">${ICON.search}<span>${esc(t)}<i class="caret"></i></span></span><b>Find papers ${ICON.arrow}</b></div>`;

const KINDS = {
  // a real paper, picked for the day
  async paper(day) {
    const [p] = await papers(await fromDay(day, "paper"), 1);
    return { theme: "sun", body: `<div class="top">${LOGO()}<span class="meta">Today's paper</span></div>
      <div class="ptext"><h1 data-fit="330">${esc(p.name)}</h1><div class="psub">${esc(p.sub)}${p.year ? ` · ${p.year}` : ""}</div></div>
      <div class="pile"><div class="ghost g1"></div><div class="ghost g2"></div>${cover(p, "big")}</div>`,
      caption: `Today's paper: ${p.name}${p.year ? `, ${p.year}` : ""}.\n${p.sub}.\n\nThe full question paper, free to read on Rewind. Set a timer and try it like the real exam.\n\n🔗 rewindpyq.com/paper/${p.id}\n\n#PYQ #${tag(p.sub)} #QuestionPaper #ExamPrep #Rewind` };
  },
  // three papers just added
  async shelf(day) {
    const l = await allPapers(); const ps = await papers(l.slice(0, 240).map((p) => p.id), 3);
    return { theme: "ink", body: `<div class="top">${LOGO(58, "#F6F4EF")}<span class="meta">rewindpyq.com</span></div>
      ${head("Fresh on Rewind.", "New papers daily.")}
      <div class="shelf">${ps.map((p, i) => cover(p, `s${i}`)).join("")}</div>`,
      caption: `Fresh on Rewind:\n${ps.map((p) => `• ${p.name}${p.year ? ` ${p.year}` : ""} (${p.sub})`).join("\n")}\n\nNew question papers every day. All free to read.\n\n🔗 rewindpyq.com\n\n#PYQ #NewOnRewind #QuestionPapers #Rewind` };
  },
  // Revi, the study helper, at work on a real paper
  async ask(day, b) {
    const [p] = await papers(await fromDay(day, "ask"), 1);
    return { theme: "warm", body: `<div class="top">${LOGO()}<span class="meta">Revi, Rewind's study helper</span></div>
      ${head(b.a, b.b)}
      <div class="win"><div class="file"><span class="fi">${ICON.doc}</span><span class="fn"><b>${esc(p.name)} ${esc(p.year)}</b><small>${esc(p.sub)} · PDF</small></span><span class="fx">${ICON.x}</span></div>
        <div class="me">${esc(b.q)}</div><div class="rv"><span class="av">${MARK(48)}</span><p>${esc(b.r)}</p></div>
        <div class="sbar in"><span class="q"><span class="hint">Ask about this paper</span></span><i class="send">${ICON.up}</i></div></div>`, caption: b.caption };
  },
  // one bold line, and one piece of the app
  async type(day, b, k) {
    const theme = ["sun", "warm", "ink"][k % 3];
    const ui = !b.ui ? "" : b.ui.kind === "search" ? search(b.ui.text)
      : b.ui.kind === "timer" ? `<div class="pill">${ICON.clock}<b>${esc(b.ui.text)}</b><span>${esc(b.ui.sub)}</span></div>`
      : b.ui.kind === "years" ? `<div class="years">${b.ui.text.split(" ").map((y, i) => `<span${i ? "" : ' class="on"'}>${y}</span>`).join("")}</div>`
      : `<div class="pill"><i class="ok">${b.ui.kind === "saved" ? ICON.save : ICON.check}</i><b>${esc(b.ui.text)}</b></div>`;
    return { theme, body: `${head(b.a, b.b, "huge")}<div class="tui">${ui}</div><div class="bot">${LOGO(58, theme === "ink" ? "#F6F4EF" : undefined)}<span class="meta">rewindpyq.com</span></div>`, caption: b.caption };
  },
  // a feature of the app, drawn as its card
  async feature(day, b, k, live) {
    let card = "", theme = k % 2 ? "sun" : "warm";
    if (b.ui === "request") card = `<div class="card steps"><b class="ct">Finding your paper</b>${b.steps.map((s, i) => `<div class="st${i === 2 ? " dim" : ""}"><i>${i < 2 ? ICON.check : ICON.bell}</i><span>${esc(s)}</span></div>`).join("")}</div>`;
    if (b.ui === "upload") { const [p] = await papers(await fromDay(day, "upload"), 1, false); card = `<div class="upic"><img src="${p.pic}"></div><div class="card done"><i class="okc">${ICON.check}</i><div><b>Your paper is live</b><small>${esc(p.name)} · ${esc(p.year)}</small><small class="cr">Shared by you. Thank you!</small></div></div>`; }
    if (b.ui === "saved") {
      const ps = await papers(await fromDay(day, "saved"), 3);
      card = `<div class="card saved">${ps.map((p) => `<div class="sv"><img src="${p.pic}"><span><b>${esc(p.name)}</b><small>${esc(p.sub)} · ${esc(p.year)}</small></span><em>${ICON.check} Offline</em></div>`).join("")}</div>`;
    }
    if (b.ui === "count") return { theme: "ink", body: `<div class="top">${LOGO(58, "#F6F4EF")}<span class="meta">rewindpyq.com</span></div>
      <div class="count"><b>${live.papers.toLocaleString("en-IN")}</b>${head(b.a, b.b)}<div class="kinds">School boards · Universities · Entrance exams · Govt jobs</div></div>`, caption: b.caption };
    return { theme, body: `<div class="top">${LOGO()}<span class="meta">rewindpyq.com</span></div>${head(b.a, b.b)}<div class="fcard">${card}</div>`, caption: b.caption };
  },
  // an AI photo under our type
  async photo(day, b, k, live, id) {
    const img = await bestPhoto(b, id); const room = ROOM_OF[b.layout] || "top";
    const h = `<h1>${br(b.light)}<b>${br(b.bold)}</b></h1>`;
    const pc = photoCard(b.card);
    const inner = b.layout === "bottom" ? `${LOGO(58, "rgba(0,0,0,.35)")}<div class="low">${pc}${h}<div class="foot">rewindpyq.com</div></div>`
      : b.layout === "center" ? `${LOGO(58, "rgba(0,0,0,.35)")}<h1 class="mid">${br(b.light)}<br>${br(b.bold)}</h1><div class="foot fc">rewindpyq.com</div>`
      : `${LOGO(58, "rgba(0,0,0,.35)")}${b.chips ? `<div class="chips">${b.chips.map((x, i) => `<span${i ? "" : ' class="on"'}>${esc(x)}</span>`).join("")}</div>` : ""}${h}${pc}<div class="foot">rewindpyq.com</div>`;
    return { theme: `photo ${b.layout} r-${room}`, body: `<div class="ph" style="background-image:url(data:image/png;base64,${img})"></div><div class="c">${inner}</div>`, caption: `${b.caption}\n\n(Photo: AI-generated)` };
  },
};
const tag = (sub) => (sub.split(" · ")[0] || "Exams").replace(/[^A-Za-z0-9]/g, "") || "Exams";
function photoCard(c) {
  if (!c) return "";
  if (c.kind === "list") return `<div class="card list">${c.rows.map(([s, d, y]) => `<div class="row"><span><b>${esc(s)}</b><small>${esc(d)}</small></span><em>${esc(y)}</em></div>`).join("")}</div>`;
  if (c.kind === "agent") return `<div class="glass">${`<b class="ct">${esc(c.title)}</b>`}${c.steps.map((s, i) => `<div class="st${i === c.steps.length - 1 ? " dim" : ""}"><i>${[ICON.search, ICON.doc, ICON.bell][i] || ICON.doc}</i><span>${esc(s)}</span></div>`).join("")}</div>`;
  if (c.kind === "chat") return `<div class="pchat"><div class="me">${esc(c.q)}</div><div class="rv"><span class="av">${MARK(44)}</span><p>${esc(c.a)}</p></div></div>`;
  return `<div class="card done sm"><i class="okc">${ICON.check}</i><div><b>${esc(c.title)}</b><small>${esc(c.sub)}</small></div></div>`;
}

const CSS = `
@font-face{font-family:I;font-weight:500;src:url(${FONT("inter", "inter-latin-500-normal")})}
@font-face{font-family:I;font-weight:600;src:url(${FONT("inter", "inter-latin-600-normal")})}
@font-face{font-family:I;font-weight:700;src:url(${FONT("inter", "inter-latin-700-normal")})}
@font-face{font-family:B;font-weight:600;src:url(${FONT("bricolage-grotesque", "bricolage-grotesque-latin-600-normal")})}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;font-family:I,sans-serif;-webkit-font-smoothing:antialiased}
svg{display:block;flex:none}
.p{position:relative;width:1080px;height:1350px;overflow:hidden;padding:84px;display:flex;flex-direction:column;--ink:#16181D;--m:rgba(22,24,29,.46);color:var(--ink)}
.sun{background:radial-gradient(rgba(22,24,29,.085) 1.1px,transparent 1.6px) 0 0/11px 11px,#FFD43B}
.warm{background:#F6F4EF}.ink{background:#16181D;--ink:#F6F4EF;--m:rgba(246,244,239,.5)}
.top,.bot{display:flex;justify-content:space-between;align-items:center}.bot{margin-top:auto}
.logo{display:flex;align-items:center;gap:14px;font:600 44px B;letter-spacing:-.035em}.logo i{font-style:normal;color:#F2685B}
.meta{font-size:28px;font-weight:500;color:var(--m)}
h1{margin-top:96px;font-size:92px;font-weight:600;line-height:1.04;letter-spacing:-.042em;text-wrap:balance}h1 .m{color:var(--m)}
h1.huge{margin-top:auto;font-size:136px;line-height:1;letter-spacing:-.05em}
/* the house card: ink line, a small ink shadow, like the site's search bar */
.sbar,.card,.win,.pill{background:#fff;color:#16181D;border:2px solid #16181D;border-radius:22px;box-shadow:0 4px 0 #16181D}
.sbar{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:14px 14px 14px 30px;font-size:34px;font-weight:500}
.sbar .q{display:flex;align-items:center;gap:18px;min-width:0;white-space:nowrap}.sbar .q svg{width:36px;color:#6D7079}
.caret{display:inline-block;width:3px;height:40px;background:#16181D;margin-left:4px;vertical-align:-8px}
.sbar b{display:flex;align-items:center;gap:12px;background:#16181D;color:#fff;font-size:28px;font-weight:600;padding:18px 26px;border-radius:14px;white-space:nowrap}.sbar b svg{width:28px}
.tui{margin-top:64px;margin-bottom:auto;display:flex}
.pill{display:flex;align-items:center;gap:18px;padding:22px 32px;font-size:32px}.pill svg{width:38px}.pill b{font-weight:600}.pill span{color:#6D7079;font-size:28px}
.pill .ok{width:52px;height:52px;border-radius:50%;background:#1E8A4C;color:#fff;display:grid;place-items:center}.pill .ok svg{width:28px}
.years{display:flex;gap:14px}.years span{font-size:34px;font-weight:600;padding:16px 26px;border-radius:16px;border:2px solid var(--ink);color:var(--ink);font-variant-numeric:tabular-nums}
.years .on{background:#16181D;color:#FFD43B;border-color:#16181D}.ink .years .on{background:#FFD43B;color:#16181D}
/* paper of the day */
.ptext h1{margin-top:110px;font-size:100px;line-height:1.02;letter-spacing:-.045em}
.psub{margin-top:26px;font-size:36px;font-weight:500;color:var(--m)}
.cover{background:#fff;color:#16181D;border:2px solid #16181D;border-bottom:0;border-radius:.6em .6em 0 0;padding:.8em .8em 0;display:flex;flex-direction:column;overflow:hidden}
.cv-top{display:flex;justify-content:space-between;font-size:.6em;color:#6D7079;font-variant-numeric:tabular-nums}
.cv-pic{margin-top:.5em;aspect-ratio:480/336;border:1px solid #E5E2DA;border-radius:.2em;overflow:hidden}.cv-pic img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.cv-t{margin-top:.5em;padding:.6em 0 1em;border-top:1px solid #D3CFC5;text-align:center;display:flex;flex-direction:column;gap:.25em}
.cv-t b{font-size:1em;font-weight:600;letter-spacing:-.02em;line-height:1.2;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.cv-t small{font-size:.6em;color:#4A4D56;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pile{position:absolute;left:50%;bottom:-2px;width:760px;transform:translateX(-50%)}
.cover.big{position:relative;font-size:38px;height:720px}
.ghost{position:absolute;inset:0 0 -40px;height:740px;background:#fff;border:2px solid #16181D;border-radius:22px 22px 0 0}
.g1{transform:rotate(-5deg) translate(-26px,30px);background:#FFF7D6}.g2{transform:rotate(4deg) translate(28px,24px)}
/* papers just added */
.shelf{position:absolute;left:60px;right:60px;bottom:-60px;display:grid;grid-template-columns:repeat(3,1fr);gap:22px;align-items:end}
.shelf .cover{font-size:25px;padding-bottom:60px;border-color:#F6F4EF}.shelf .s1{margin-bottom:70px}
/* Revi */
.win{margin-top:auto;padding:34px;display:flex;flex-direction:column;gap:30px;border-radius:30px;box-shadow:0 6px 0 #16181D}
.file{display:flex;align-items:center;gap:20px;padding:16px 20px;border:1.5px solid #D3CFC5;border-radius:18px;align-self:flex-start;max-width:100%}
.fi{width:60px;height:60px;border-radius:14px;background:#FFD43B;border:2px solid #16181D;display:grid;place-items:center;flex:none}.fi svg{width:30px}
.fn{display:flex;flex-direction:column;min-width:0}.fn b{font-size:30px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:600px}.fn small{font-size:24px;color:#6D7079}
.fx{color:#8E96AA}.fx svg{width:28px}
.me{align-self:flex-end;max-width:84%;background:#16181D;color:#fff;font-size:36px;line-height:1.3;padding:20px 28px;border-radius:26px 26px 8px 26px}
.rv{display:flex;gap:18px;align-items:flex-start}.rv p{font-size:36px;line-height:1.36;-webkit-mask-image:linear-gradient(180deg,#000 45%,transparent);mask-image:linear-gradient(180deg,#000 45%,transparent);max-height:200px}
.sbar.in{box-shadow:none;border-width:1.5px;padding:12px 12px 12px 28px}.hint{color:#8E96AA}
.send{width:68px;height:68px;border-radius:50%;background:#16181D;color:#fff;display:grid;place-items:center}.send svg{width:32px}
/* features */
.fcard{margin-top:auto;display:flex;flex-direction:column}.fcard .card{font-size:1.2em}.card{padding:34px 38px}
.ct{display:block;font-size:30px;font-weight:600;margin-bottom:8px}
.st{display:flex;align-items:center;gap:20px;font-size:32px;margin-top:20px}.st i{width:52px;height:52px;border-radius:50%;background:#16181D;color:#FFD43B;display:grid;place-items:center}.st i svg{width:26px}
.st.dim{opacity:.5}.st.dim i{background:none;color:#16181D;border:2px solid #16181D}
.steps .ct{font-size:36px}.steps .st{font-size:40px;margin-top:30px}.steps .st i{width:64px;height:64px}.steps .st i svg{width:32px}
.done{display:flex;align-items:center;gap:30px;padding:40px 48px 40px 40px}.okc{width:84px;height:84px;border-radius:50%;background:#1E8A4C;color:#fff;display:grid;place-items:center;flex:none}.okc svg{width:44px}
.done b{display:block;font-size:46px;font-weight:600;letter-spacing:-.02em}.done small{display:block;font-size:32px;color:#4A4D56;margin-top:6px}.done .cr{color:#1E8A4C;font-weight:500}
.upic{align-self:center;width:620px;margin-bottom:-14px;padding:22px 22px 36px;background:#fff;border:2px solid #16181D;border-radius:22px 22px 0 0;transform:rotate(-3deg)}.upic img{width:100%;display:block;border:1px solid #E5E2DA;border-radius:6px}
.saved{width:100%;padding:12px 30px}.sv{display:flex;align-items:center;gap:26px;padding:28px 0;border-bottom:1px solid #E5E2DA}.sv:last-child{border:0}
.sv img{width:150px;height:105px;object-fit:cover;object-position:top;border:1px solid #D3CFC5;border-radius:8px}.sv span{flex:1;min-width:0}
.sv b{display:block;font-size:34px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sv small{font-size:26px;color:#6D7079}
.sv em{font-style:normal;display:flex;align-items:center;gap:8px;font-size:24px;font-weight:600;color:#1E8A4C;background:#E8F5EC;padding:10px 16px;border-radius:999px;white-space:nowrap}.sv em svg{width:22px}
.count{margin-top:auto;margin-bottom:auto}.count>b{display:block;font-size:250px;font-weight:700;letter-spacing:-.06em;line-height:.9;color:#FFD43B;font-variant-numeric:tabular-nums}
.count h1{margin-top:30px}.kinds{margin-top:44px;font-size:30px;color:var(--m)}
/* photos */
.photo{padding:0;color:#fff;background:#222}.ph{position:absolute;inset:0;background:center/cover;filter:saturate(.86) contrast(.93) brightness(1.02)}
.photo:before{content:"";position:absolute;inset:0;z-index:1}
.r-top:before{background:linear-gradient(180deg,rgba(10,10,10,.36) 0%,rgba(10,10,10,.12) 36%,rgba(10,10,10,0) 54%)}
.r-bottom:before{background:linear-gradient(0deg,rgba(10,10,10,.55) 0%,rgba(10,10,10,.18) 36%,rgba(10,10,10,0) 56%),linear-gradient(180deg,rgba(10,10,10,.25) 0%,rgba(10,10,10,0) 14%)}
.r-middle:before{background:radial-gradient(ellipse at 50% 42%,rgba(10,10,10,.32) 0%,rgba(10,10,10,.06) 60%,rgba(10,10,10,0) 80%)}
.photo:after{content:"";position:absolute;inset:0;z-index:2;opacity:.22;mix-blend-mode:overlay;background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
.c{position:absolute;inset:0;z-index:3;padding:84px;display:flex;flex-direction:column}
.photo h1{margin-top:56px;font-size:84px;font-weight:500;text-shadow:0 2px 30px rgba(0,0,0,.22)}.photo h1 b{display:block;font-weight:700}
.photo .card,.glass,.pchat{margin-top:44px;align-self:flex-start}
.photo .card{border:0;box-shadow:0 24px 60px -20px rgba(0,0,0,.45)}
.list{padding:12px 30px;width:640px}.row{display:flex;justify-content:space-between;align-items:center;padding:18px 0;border-bottom:1px solid #E5E2DA}.row:last-child{border:0}
.row b{display:block;font-size:32px;font-weight:600}.row small{font-size:25px;color:#545C73}.row em{font-style:normal;font-size:26px;font-weight:600;background:#FFF4C7;padding:8px 18px;border-radius:999px}
.done.sm b{font-size:34px}.done.sm .okc{width:64px;height:64px}.done.sm .okc svg{width:32px}
.glass{background:rgba(16,20,34,.42);-webkit-backdrop-filter:blur(26px);backdrop-filter:blur(26px);border-radius:30px;padding:30px 38px;min-width:600px}
.glass .st i{background:rgba(255,255,255,.16);color:#fff}.glass .st.dim i{border-color:rgba(255,255,255,.6);color:#fff}
.pchat{display:flex;flex-direction:column;gap:16px;max-width:760px}.pchat .me{background:#fff;color:#16181D}
.pchat .rv p{background:rgba(16,20,34,.45);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);font-size:30px;padding:20px 28px;border-radius:26px 26px 26px 8px;-webkit-mask-image:none;mask-image:none}
.chips{margin-top:48px;align-self:flex-start;display:flex;gap:4px;padding:6px;border-radius:999px;background:rgba(255,255,255,.22);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px)}
.chips span{padding:14px 30px;border-radius:999px;font-size:28px;font-weight:500;color:rgba(255,255,255,.82)}.chips .on{background:#fff;color:#16181D}
.foot{margin-top:auto;font-size:32px;font-weight:500;text-shadow:0 1px 14px rgba(0,0,0,.45)}.foot.fc{text-align:center}
.low{margin-top:auto}.low .foot{margin-top:36px}.low h1{margin-top:40px}
.center .c{align-items:center;text-align:center}.center .logo{align-self:flex-start}
h1.mid{margin-top:auto;font-size:100px;font-weight:700;line-height:1;letter-spacing:-.045em;text-shadow:0 2px 30px rgba(0,0,0,.25)}`;
const page = (v) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><div class="p ${v.theme}">${v.body}</div></body></html>`;

// headlines shrink until they fit their room (data-fit="max height in px", or 3 lines' worth)
const fit = () => { for (const h of document.querySelectorAll("[data-fit]")) { const max = Number(h.dataset.fit) || parseFloat(getComputedStyle(h).fontSize) * 3.3; let s = parseFloat(getComputedStyle(h).fontSize); while (h.offsetHeight > max && s > 40) h.style.fontSize = `${(s -= 4)}px`; } };

// ---- making a post --------------------------------------------------------------------------------------------
async function make(day, live, out, pg) {
  let { kind, k } = plan(day, SERIES.week), v, id;
  for (const tryKind of [kind, "type"]) { // a post goes out even when the photo or the site fails: the type post needs nothing
    if (tryKind !== kind) k = plan(day, SERIES.week).n; // the fallback's pick, by day
    const pool = SERIES[tryKind], b = Array.isArray(pool) ? fill(pool[k % pool.length], live) : null;
    id = `${tryKind}-${day}`;
    try { v = await KINDS[tryKind](day, b, k, live, id); kind = tryKind; break; } catch (e) { console.log(`${id}: ${e.message}${tryKind === "type" ? "" : ", making the type post instead"}`); }
  }
  if (!v) return null;
  writeFileSync(`${HERE}.post.html`, page(v)); // next to node_modules, so the font paths resolve
  await pg.goto(`file://${HERE}.post.html`, { waitUntil: "load" }); await pg.evaluate(() => document.fonts.ready); await pg.evaluate(fit);
  const file = `${out}/${id}.jpg`; await pg.screenshot({ path: file, type: "jpeg", quality: 92 });
  console.log(`${id}: made`); return { file, id, caption: v.caption };
}
// {papers} in any text becomes the live count, e.g. "15,000+"
const fill = (v, live) => typeof v === "string" ? v.replaceAll("{papers}", `${(Math.floor(live.papers / 1000) * 1000).toLocaleString("en-IN")}+`)
  : Array.isArray(v) ? v.map((x) => fill(x, live)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([a, x]) => [a, fill(x, live)])) : v;

// 7:30 pm in India, the evening after the post is made (the job runs at 6:15 pm, or later when GitHub is late)
// NOW=1 (run by hand): a couple of minutes from now, just time enough for the Skip button
const publishAt = () => { if (process.env.NOW === "1") return new Date(Date.now() + 2 * 60_000).toISOString(); const d = new Date(); d.setUTCHours(14, 0, 0, 0); if (d.getTime() < Date.now() + 30 * 60_000) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString(); };

async function main() {
  const live = await (await fetch(`${API}/social/stats`)).json(); // live numbers from Rewind, never hard-coded
  if (!(live.papers > 0)) throw new Error("couldn't read the live paper count");
  const out = process.argv[2] || "."; const preview = Number(process.env.PREVIEW) || 0;
  const when = publishAt(); const first = istDay(when);
  let days = [first];
  if (preview) { // the next n days, or only the kinds asked for
    const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
    days = Array.from({ length: preview }, (_, i) => istDay(Date.parse(`${first}T12:00:00Z`) + i * 864e5)).filter((d) => !only || only.includes(plan(d, SERIES.week).kind));
  } else {
    const done = ((await (await fetch(`${API}/social/list`, { headers: { "x-sync-key": KEY } })).json()).posts || []).filter((p) => p.status !== "failed").map((p) => p.id);
    if (done.some((id) => id.endsWith(`-${first}`)) && process.env.NOW !== "1") { console.log(`The post for ${first} is already made. Nothing to do.`); return; }
  }
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const pg = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  for (const day of days) {
    const m = await make(day, live, out, pg); if (!m) continue;
    if (preview) { writeFileSync(`${out}/${m.id}.txt`, m.caption); continue; }
    const id = process.env.NOW === "1" ? `${m.id}-now${Date.now() % 1e5}` : m.id;
    const up = await call("/social/upload", { id, image: readFileSync(m.file).toString("base64"), caption: m.caption, publish_at: when });
    // the heads-up on Ritesh's phone: the picture, the time, and a Skip button
    if (NTFY) await fetch(NTFY, { method: "POST", headers: { Title: process.env.NOW === "1" ? "Instagram post going out in ~5 minutes" : "Today's Instagram post (7:30 pm)", Tags: "camera", Attach: up.image, Actions: `view, Skip this post, ${up.skip}` }, body: m.caption.split("\n")[0] });
    console.log(`${id}: handed over, goes out at ${when}`);
  }
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
