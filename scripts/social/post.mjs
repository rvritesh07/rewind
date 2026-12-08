// Rewind's daily Instagram post. A week of different kinds (series.json "week", picked by plan.mjs), so the grid never
// repeats itself: a real paper of the day, a line of type, Revi at work, one AI photo (Cloudflare FLUX.2 klein 9B through
// the data service, the best of a few tries by an AI check), papers just added, an app feature, and the week's anchor:
// "Asked again", a carousel of the questions one exam keeps asking, from the guides on the site.
// Papers and guides come live from rewindpyq.com (its sitemap, /api/papers/brief, /api/thumb, /guides), so those posts
// are new every time.
//   node post.mjs <outDir>     make today's post and hand it to the data service, which posts it at publish time
//   env: DATA_SYNC_KEY; PREVIEW=n: make the next n days' posts, hand nothing over; ONLY=kind,kind (with PREVIEW);
//        AT=<time>: the story's time, once (instead of 9 am)
//        STORY=1: the story only (with NOW=1: post it right away; with PREVIEW: the next n days' stories)
//        PER=photo tries; PW_CHANNEL=chrome (GitHub's runners have Chrome); MOCK_PHOTO=file.png (no image calls)
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { plan, istDay, hash, guide, storyAt, dayNo } from "./plan.mjs";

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
- real: how much it looks like a real photograph (10) rather than an AI image (0). Lower it for waxy or plastic skin, perfect symmetrical faces, extra or broken fingers, melted objects, garbled text, a glossy stock-photo look.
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
const bestPhoto = (b, id) => { const room = ROOM[ROOM_OF[b.layout] || "top"]; return shoot(STYLE(b.scene, room), room, 1080, 1350, id); };
async function shoot(prompt, room, width, height, id) {
  if (process.env.MOCK_PHOTO) return readFileSync(process.env.MOCK_PHOTO).toString("base64");
  const shots = [];
  for (let k = 1; k <= (Number(process.env.PER) || 3); k++) {
    try {
      const { image } = await call("/ai/image", { prompt, width, height, model: process.env.IMAGE_MODEL }); // none: the data service tries FLUX.2 klein 9B, then dev, then schnell
      const v = await judge(image, room); shots.push({ image, ...v });
      console.log(`${id} photo ${k}: real ${v.real}/10${v.clear ? "" : ", text area busy"}${v.problems ? ` (${v.problems})` : ""}`);
    } catch (e) { console.log(`${id} photo ${k} failed: ${e.message}`); }
  }
  const best = shots.filter((s) => s.clear && s.real >= 6).sort((x, y) => y.real - x.real)[0];
  if (!best) throw new Error("no photo good enough"); return best.image;
}

// ---- the pieces, drawn like the app (rewindpyq.com) ---------------------------------------------------------------
// The house mark is the highlighter: Rewind's yellow is the stroke every student draws over the question that matters.
// In copy, [words in brackets] get it. On the yellow posts it turns to ink.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const br = (s) => esc(s).replaceAll("\n", "<br>").replace(/\[([^\]]+)\]/g, '<span class="hl">$1</span>');
const MARK = (n, ink = "#16181D") => `<svg viewBox="0 0 40 40" width="${n}" height="${n}"><rect x="5.5" y="5.5" width="32" height="32" rx="9" fill="${ink}"/><rect x="2" y="2" width="32" height="32" rx="9" fill="#FFD43B" stroke="#16181D" stroke-width="2.6"/><path d="M17.5 12 11.5 18l6 6M25.5 12l-6 6 6 6" fill="none" stroke="#16181D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const LOGO = (n = 58, ink) => `<div class="logo">${MARK(n, ink)}<span>rewind<i>.</i></span></div>`;
// every post signs off the same way, at the bottom: the logo and the address
const FOOT = (ink, url = "rewindpyq.com") => `<div class="ft">${LOGO(46, ink)}<span>${esc(url)}</span></div>`;
const I = (d, w = 2.4) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  arrow: I(`<path d="M5 12h14M13 6l6 6-6 6"/>`, 2.6), up: I(`<path d="M12 19V5M6 11l6-6 6 6"/>`, 2.8),
  check: I(`<path d="m5 12.5 4.5 4.5L19 7.5"/>`, 3), search: I(`<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>`),
  doc: I(`<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/>`, 2.2), bell: I(`<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>`, 2.2),
  x: I(`<path d="M6 6l12 12M18 6 6 18"/>`), save: I(`<path d="M6 3h12v18l-6-4-6 4z"/>`, 2.2), clock: I(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`, 2.2),
};
// a paper's card, as on the site's home page (.rw-cover); sized by its font-size
const cover = (p, cls = "") => `<div class="cover ${cls}"><div class="cv-top"><span>Question paper</span><span>${esc(p.year)}</span></div><div class="cv-pic"><img src="${p.pic}"></div><div class="cv-t"><b>${esc(p.name)}</b><small>${esc(p.sub)}</small></div></div>`;
const head = (a, b, cls = "") => `<h1 class="${cls}" data-fit>${br(a)}${b ? `<br>${br(`[${b}]`)}` : ""}</h1>`;
const search = (t) => `<div class="sbar"><span class="q">${ICON.search}<span>${esc(t)}<i class="caret"></i></span></span><b>Find papers ${ICON.arrow}</b></div>`;
const yearsRow = (q, g) => { const all = []; for (let y = g.from; y <= g.to; y++) all.push(y);
  return `<div class="yrs">${all.map((y) => `<span class="${q.years.includes(y) ? "on" : ""}">${q.years.includes(y) ? ICON.check : ""}<b>’${String(y).slice(2)}</b></span>`).join("")}</div>`; };
const GUIDES = async () => { const x = await (await fetch(`${SITE}/sitemap.xml`)).text(); return [...new Set([...x.matchAll(/\/guides\/([a-z0-9-]+-repeated-questions)<\/loc>/g)].map((m) => m[1]))].sort(); };

const KINDS = {
  // the week's anchor, a carousel: the questions one subject's exam keeps asking, from a guide Ritesh reviewed
  async asked(day, b, k) {
    const list = await GUIDES(); if (!list.length) throw new Error("no repeated-questions guide yet");
    const slug = list[k % list.length], g = guide(await (await fetch(`${SITE}/guides/${slug}`)).text());
    let at = Math.floor(k / list.length) * 5; if (at > g.qs.length - 3) at = 0; // the same guide again: its next five
    const qs = g.qs.slice(at, at + 5), n = qs.length, sub = `${g.subject} · ${g.body}`;
    const slides = [{ theme: "sun", body: `<div class="top">${LOGO()}<span class="meta swipe">Swipe ${ICON.arrow}</span></div>
      <h1 class="cvh" data-fit="560">${n} questions<br>that keep<br>${br("[coming back.]")}</h1>
      <div class="from">${esc(sub)}<br>From ${g.papers || "all the"} papers, ${g.from}–${g.to}</div>
      <div class="sheet low"><div class="sh-h"><span>${esc(g.body)}</span><span>${esc(g.subject)}</span></div><p class="qt"><b>1.</b> <span class="hl">${esc(qs[0].en)}</span></p><p class="yr">Asked in ${qs[0].years.join(", ")}</p></div>` },
      ...qs.map((q, i) => ({ theme: "paper", body: `<div class="top"><div class="qn"><b>Q${i + 1}</b><span>of ${n}</span></div><span class="meta r">${esc(g.subject)}<br>${esc(g.body)}</span></div>
      <div class="qbox"><p class="qt big" data-fit="560"><span class="hl">${esc(q.en)}</span></p>${q.hi ? `<p class="hi">${esc(q.hi)}</p>` : ""}</div>
      <div class="when"><b>Asked in <em>${q.years.length} of ${g.to - g.from + 1}</em> years</b>${yearsRow(q, g)}</div>${FOOT()}` })),
      { theme: "ink", body: `<h1 class="end" data-fit="600">All ${g.total} questions<br>that come back,<br>${br("[with the papers.]")}</h1>
      <div class="sbar go"><span class="q">${ICON.search}<span>${esc(`${g.body} ${g.subject}`)}</span></span><b>Guides ${ICON.arrow}</b></div>
      <div class="savep">${ICON.save}<span>Save this post for your exam</span></div>${FOOT("#F6F4EF")}` }];
    const tag = g.body.replace(/[^A-Za-z0-9]/g, "");
    return { slides, caption: `${n} questions ${g.body} keeps asking in ${g.subject}, from ${g.papers || "its"} papers (${g.from}–${g.to}):\n\n${qs.map((q, i) => `${i + 1}. ${q.en} (asked in ${q.years.length} years)`).join("\n")}\n\nAll ${g.total} repeated questions, each with the papers it came from:\n🔗 rewindpyq.com/guides/${slug}\n\nSave this for your exam 📌\n\n#${tag} #RepeatedQuestions #PYQ #ExamPrep #Rewind` };
  },
  // a real paper, picked for the day
  async paper(day) {
    const [p] = await papers(await fromDay(day, "paper"), 1);
    return { theme: "sun", body: `<div class="top">${LOGO()}<span class="meta">Today's paper</span></div>
      <div class="ptext"><h1 data-fit="330">${esc(p.name)}</h1><div class="psub">${esc(p.sub)}${p.year ? ` · ${p.year}` : ""}</div></div>
      <div class="pile">${cover(p, "big")}</div>`,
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
  // Revi at work on a real paper: the student's question is the headline
  async ask(day, b) {
    const [p] = await papers(await fromDay(day, "ask"), 1);
    return { theme: "warm", body: `<div class="rvl">${MARK(56)}<b>Ask Revi</b><span>Rewind's study helper</span></div>
      <div class="qb" data-fit="430">${esc(b.q)}</div>
      <div class="ra"><p>${br(b.r)}</p></div>
      <div class="file"><span class="fi">${ICON.doc}</span><span class="fn"><b>${esc(p.name)} ${esc(p.year)}</b><small>${esc(p.sub)} · PDF</small></span><span class="fx">${ICON.x}</span></div>
      ${FOOT()}`, caption: b.caption };
  },
  // one big line of type, a word of it highlighted
  async type(day, b, k) {
    const theme = ["warm", "ink", "sun"][k % 3];
    const ui = b.search ? search(b.search) : "";
    return { theme, body: `<h1 class="huge" data-fit="760">${br(b.t)}</h1><div class="tui">${ui}</div>${FOOT(theme === "ink" ? "#F6F4EF" : undefined)}`, caption: b.caption };
  },
  // a feature of the app, drawn as its card
  async feature(day, b, k, live) {
    let card = "", theme = k % 2 ? "sun" : "warm";
    if (b.ui === "request") card = `<div class="card steps"><b class="ct">Finding your paper</b>${b.steps.map((s, i) => `<div class="st${i === 2 ? " dim" : ""}"><i>${i < 2 ? ICON.check : ICON.bell}</i><span>${esc(s)}</span></div>`).join("")}</div>`;
    if (b.ui === "upload") { const [p] = await papers(await fromDay(day, "upload"), 1, false); card = `<div class="upic"><img src="${p.pic}"></div><div class="card done"><i class="okc">${ICON.check}</i><div><b>Your paper is live</b><small>${esc(p.name)} · ${esc(p.year)}</small><small class="cr">Shared by you. Thank you!</small></div></div>`; }
    if (b.ui === "saved") {
      const ps = await papers(await fromDay(day, "saved"), 3);
      card = `<div class="card saved">${ps.map((p) => `<div class="sv"><img src="${p.pic}"><span><b>${esc(p.name)}</b><small>${esc(p.sub)} · ${esc(p.year)}</small></span><em>${ICON.check}Offline</em></div>`).join("")}</div>`;
    }
    if (b.ui === "count") return { theme: "ink", body: `<div class="count"><b>${live.papers.toLocaleString("en-IN")}</b>${head(b.a, b.b)}<div class="kinds">School boards · Universities · Entrance exams · Govt jobs</div></div>${FOOT("#F6F4EF")}`, caption: b.caption };
    return { theme, body: `${head(b.a, b.b, "ftop")}<div class="fcard">${card}</div>${FOOT()}`, caption: b.caption };
  },
  // an AI photo under our type (once a week)
  async photo(day, b, k, live, id) {
    const img = await bestPhoto(b, id); const room = ROOM_OF[b.layout] || "top";
    const h = `<h1>${br(b.light)}<b>${br(b.bold)}</b></h1>`;
    const pc = photoCard(b.card);
    const inner = b.layout === "bottom" ? `${LOGO(58, "rgba(0,0,0,.35)")}<div class="low">${pc}${h}<div class="foot">rewindpyq.com</div></div>`
      : b.layout === "center" ? `${LOGO(58, "rgba(0,0,0,.35)")}<h1 class="mid">${br(b.light)}<br>${br(b.bold)}</h1><div class="foot fc">rewindpyq.com</div>`
      : `${LOGO(58, "rgba(0,0,0,.35)")}${h}${pc}<div class="foot">rewindpyq.com</div>`;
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

// ---- the daily story (1080 × 1920, 9 am): its own week (series.json "stories"), never the day's post again ----------
// A natural, textured photo (series.json "scenes", a new one each day) with our type and one card on top. Modern and
// crisp, unlike the film look of the feed's photo. Instagram covers the top ~230px and the bottom ~300px: kept clear.
const SCENE = (scene) => `Modern editorial photograph, full-frame digital camera, 35mm lens, natural daylight. ${scene}. Crisp and true-to-life colours, gentle contrast, soft natural shadows, rich fine texture you could almost touch. Set in India, in the everyday world of students and exams. Calm, minimal and uncluttered, like a 2025 brand campaign. The top half of the frame is a plain surface (wall, window or shade) with nothing in it, in deep, rich mid-to-dark tones. Not vintage, not film, not faded, no grain, no HDR, not oversaturated. No text, letters, logos or watermarks.`;
const SROOM = "The top half of the frame, where the headline goes.";
const bold = (s) => esc(s).replaceAll("\n", "<br>").replace(/\[([^\]]+)\]/g, "<b>$1</b>"); // on a photo, [words] go bold, no highlighter
const STORY = {
  // a repeated question; how often it came back is printed upside down, like the answers in a puzzle book
  async guess(day, b, k) {
    const list = await GUIDES(); if (!list.length) throw new Error("no repeated-questions guide yet");
    const slug = list[k % list.length], g = guide(await (await fetch(`${SITE}/guides/${slug}`)).text());
    const q = g.qs[Math.floor(k / list.length) % g.qs.length];
    return { note: `Guess: ${q.en}`, body: `<h1 class="sh">${bold("Guess how many years\nthis one [has come up.]")}</h1>
      <div class="scard"><p class="sq" data-fit="560">${esc(q.en)}</p>${q.hi && q.hi.length < 140 ? `<p class="shi">${esc(q.hi)}</p>` : ""}<p class="smeta">${esc(g.body)} · ${esc(g.subject)}</p></div>
      <div class="sglass flip"><b>${q.years.length} of the last ${g.to - g.from + 1} years</b><span>${q.years.join(", ")}</span></div>` };
  },
  // a study habit, in one line of type
  async tip(day, b) {
    return { note: b.t.replace(/[[\]]/g, ""), body: `<h1 class="sh big" data-fit="700">${bold(b.t)}</h1><p class="ssub">${esc(b.s)}</p>` };
  },
  // papers just added
  async new(day) {
    const l = (await allPapers()).slice(0, 240), s = hash(day + "new") % l.length;
    const ps = await papers([...l.slice(s), ...l.slice(0, s)].map((p) => p.id), 3);
    return { note: `Fresh on Rewind: ${ps.map((p) => p.name).join(", ")}`, body: `<h1 class="sh">${bold("Fresh on Rewind.\n[Free to read.]")}</h1>
      <div class="scard slist">${ps.map((p) => `<div class="sv"><img src="${p.pic}"><span><b>${esc(p.name)}</b><small>${esc(p.sub)} · ${esc(p.year)}</small></span></div>`).join("")}</div>` };
  },
  // a student asking Revi, as the app's prompt box, and the start of its reply
  async revi(day, b, k) {
    const a = SERIES.ask[(k + 2) % SERIES.ask.length];
    return { note: `Ask Revi: ${a.q}`, body: `<h1 class="sh">${bold("Stuck on a question?\n[Ask Revi.]")}</h1>
      <div class="scard ask"><p>${esc(a.q)}</p><span class="go">${ICON.up}</span></div>
      <div class="sglass reply"><span class="av">${MARK(40)}</span><p>${esc(a.r)}</p></div>` };
  },
  // tonight's practice paper
  async paper(day) {
    const [p] = await papers(await fromDay(day, "story"), 1);
    return { note: `Tonight's practice paper: ${p.name} ${p.year}`, body: `<h1 class="sh">${bold("Tonight's paper.\n[Three hours, phone away.]")}</h1>
      <div class="scov">${cover(p, "big")}</div>` };
  },
};

const CSS = `
@font-face{font-family:I;font-weight:500;src:url(${FONT("inter", "inter-latin-500-normal")})}
@font-face{font-family:I;font-weight:600;src:url(${FONT("inter", "inter-latin-600-normal")})}
@font-face{font-family:I;font-weight:700;src:url(${FONT("inter", "inter-latin-700-normal")})}
@font-face{font-family:S;font-weight:400;src:url(${FONT("source-serif-4", "source-serif-4-latin-400-normal")})}
@font-face{font-family:S;font-weight:600;src:url(${FONT("source-serif-4", "source-serif-4-latin-600-normal")})}
@font-face{font-family:M;font-weight:400;src:url(${FONT("mukta", "mukta-devanagari-400-normal")})}
@font-face{font-family:B;font-weight:600;src:url(${FONT("bricolage-grotesque", "bricolage-grotesque-latin-600-normal")})}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;font-family:I,sans-serif;-webkit-font-smoothing:antialiased}
svg{display:block;flex:none}
.p{position:relative;width:1080px;height:1350px;overflow:hidden;padding:84px;display:flex;flex-direction:column;--ink:#16181D;--m:rgba(22,24,29,.46);color:var(--ink)}
.sun{background:radial-gradient(rgba(22,24,29,.085) 1.1px,transparent 1.6px) 0 0/11px 11px,#FFD43B}
.warm{background:#F6F4EF}.paper{background:#FBFAF6}.ink{background:#16181D;--ink:#F6F4EF;--m:rgba(246,244,239,.5)}
.top,.bot{display:flex;justify-content:space-between;align-items:center}.bot{margin-top:auto}
.logo{display:flex;align-items:center;gap:14px;font:600 44px B;letter-spacing:-.035em}.logo i{font-style:normal;color:#F2685B}
.meta{font-size:28px;font-weight:500;color:var(--m)}
h1{margin-top:96px;font-size:92px;font-weight:600;line-height:1.04;letter-spacing:-.042em;text-wrap:balance}
h1.huge{margin-top:auto;font-size:128px;line-height:1.02;letter-spacing:-.05em;text-wrap:pretty}
/* the highlighter: a hand-drawn yellow swipe behind the words (ink on the yellow posts) */
.hl{background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 20' preserveAspectRatio='none'><path d='M1.5 3.4C24 1.7 62 2.5 99 1.6l-1.3 15.9C68 19.3 33 18.5.6 18.7z' fill='%23FFD43B'/></svg>") 0 60%/100% 86% no-repeat;padding:0 .12em;margin:0 -.08em;-webkit-box-decoration-break:clone;box-decoration-break:clone;color:#16181D}
.sun .hl{background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 20' preserveAspectRatio='none'><path d='M1.5 3.4C24 1.7 62 2.5 99 1.6l-1.3 15.9C68 19.3 33 18.5.6 18.7z' fill='%2316181D'/></svg>");color:#FFD43B}
.sun .sheet .hl{background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 20' preserveAspectRatio='none'><path d='M1.5 3.4C24 1.7 62 2.5 99 1.6l-1.3 15.9C68 19.3 33 18.5.6 18.7z' fill='%23FFD43B'/></svg>");color:#16181D}
.ft{margin-top:auto;padding-top:40px;display:flex;justify-content:space-between;align-items:center}.ft .logo{font-size:36px;gap:12px}.ft>span{font-size:28px;font-weight:500;color:var(--m)}
/* asked again: the carousel */
h1.cvh{margin-top:110px;font-size:126px;line-height:.98;letter-spacing:-.052em}
.from{margin-top:34px;font-size:32px;font-weight:500;line-height:1.4;color:var(--m)}
.sheet{background:#fff;color:#16181D;border:2px solid #16181D;border-radius:20px;padding:36px 44px;box-shadow:0 6px 0 #16181D}
.sheet.low{position:absolute;left:84px;right:84px;bottom:-24px;padding-bottom:60px}.sheet .yr{margin-top:26px;font:400 26px S;color:#6D7079}
.sh-h{display:flex;justify-content:space-between;gap:30px;font:400 24px S;color:#6D7079;border-bottom:1.5px solid #16181D;padding-bottom:16px;margin-bottom:26px;white-space:nowrap;overflow:hidden}
.qt{font:600 44px/1.34 S;letter-spacing:-.005em}.qt b{font-weight:600}
.qn{display:flex;align-items:baseline;gap:12px}.qn b{font-size:92px;font-weight:700;letter-spacing:-.05em;line-height:.85}.qn span{font-size:30px;font-weight:500;color:var(--m)}
.meta.r{text-align:right;line-height:1.35;font-size:26px}
.qbox{margin-top:auto;display:flex;flex-direction:column}
.qt.big{font-size:74px;line-height:1.3}.swipe{display:flex;align-items:center;gap:12px}.swipe svg{width:34px}
.hi{margin-top:34px;font:400 40px/1.55 M,I;color:#4A4D56}
.when{margin-top:auto;padding-top:56px}.when>b{display:block;font-size:34px;font-weight:500;margin-bottom:20px}.when em{font-style:normal;font-weight:700}.when+.ft{margin-top:44px}
.yrs{display:flex;gap:10px}.yrs span{flex:1;height:104px;border-radius:14px;border:2px dashed #CFCAC0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:16px;gap:6px;color:#B3AEA4}
.yrs b{font-size:26px;font-weight:600;font-variant-numeric:tabular-nums}.yrs svg{width:30px}
.yrs .on{background:#16181D;border:2px solid #16181D;color:#FFD43B}
h1.end{margin-top:auto;font-size:100px}
.sbar.go{margin-top:64px}.savep{margin-top:34px;display:flex;align-items:center;gap:14px;font-size:30px;color:var(--m)}.savep svg{width:32px}
/* the house card: ink line, a small ink shadow, like the site's search bar */
.sbar,.card{background:#fff;color:#16181D;border:2px solid #16181D;border-radius:22px;box-shadow:0 4px 0 #16181D}
.sbar{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:14px 14px 14px 30px;font-size:34px;font-weight:500}
.sbar .q{display:flex;align-items:center;gap:18px;min-width:0;white-space:nowrap}.sbar .q svg{width:36px;color:#6D7079}
.caret{display:inline-block;width:3px;height:40px;background:#16181D;margin-left:4px;vertical-align:-8px}
.sbar b{display:flex;align-items:center;gap:12px;background:#16181D;color:#fff;font-size:28px;font-weight:600;padding:18px 26px;border-radius:14px;white-space:nowrap}.sbar b svg{width:28px}
.tui{margin-top:56px;display:flex}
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
/* papers just added */
.shelf{position:absolute;left:60px;right:60px;bottom:-60px;display:grid;grid-template-columns:repeat(3,1fr);gap:22px;align-items:end}
.shelf .cover{font-size:25px;padding-bottom:60px;border-color:#F6F4EF}.shelf .s1{margin-bottom:70px}
/* Revi: the student's question is the headline */
.rvl{display:flex;align-items:center;gap:16px;font-size:30px}.rvl b{font-weight:600}.rvl span{color:var(--m)}
.qb{margin-top:auto;align-self:flex-end;max-width:94%;background:#16181D;color:#fff;font-size:76px;font-weight:600;letter-spacing:-.035em;line-height:1.08;padding:38px 50px 44px;border-radius:56px 56px 14px 56px;text-wrap:balance}
.ra{margin-top:46px;max-width:92%}.ra p{font-size:42px;line-height:1.42;max-height:240px;overflow:hidden;-webkit-mask-image:linear-gradient(180deg,#000 50%,transparent);mask-image:linear-gradient(180deg,#000 50%,transparent)}
.file{margin-top:auto;background:#fff;display:flex;align-items:center;gap:20px;padding:16px 20px;border:1.5px solid #D3CFC5;border-radius:18px;align-self:flex-start;max-width:100%}
.fi{width:60px;height:60px;border-radius:14px;background:#FFD43B;border:2px solid #16181D;display:grid;place-items:center;flex:none}.fi svg{width:30px}
.fn{display:flex;flex-direction:column;min-width:0}.fn b{font-size:30px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:600px}.fn small{font-size:24px;color:#6D7079}
.fx{color:#8E96AA}.fx svg{width:28px}
.me{align-self:flex-end;max-width:84%;background:#16181D;color:#fff;font-size:36px;line-height:1.3;padding:20px 28px;border-radius:26px 26px 8px 26px}
.rv{display:flex;gap:18px;align-items:flex-start}.rv p{font-size:36px;line-height:1.36;-webkit-mask-image:linear-gradient(180deg,#000 45%,transparent);mask-image:linear-gradient(180deg,#000 45%,transparent);max-height:200px}
.file+.ft{margin-top:40px}
/* features */
.fcard{margin-top:auto;display:flex;flex-direction:column}.fcard+.ft{margin-top:56px}.fcard .card{font-size:1.2em}.card{padding:34px 38px}
.ct{display:block;font-size:30px;font-weight:600;margin-bottom:8px}
.st{display:flex;align-items:center;gap:20px;font-size:32px;margin-top:20px}.st i{width:52px;height:52px;border-radius:50%;background:#16181D;color:#FFD43B;display:grid;place-items:center}.st i svg{width:26px}
.st.dim{opacity:.5}.st.dim i{background:none;color:#16181D;border:2px solid #16181D}
.steps .ct{font-size:36px}.steps .st{font-size:40px;margin-top:30px}.steps .st i{width:64px;height:64px}.steps .st i svg{width:32px}
.done{display:flex;align-items:center;gap:30px;padding:40px 48px 40px 40px}.okc{width:84px;height:84px;border-radius:50%;background:#1E8A4C;color:#fff;display:grid;place-items:center;flex:none}.okc svg{width:44px}
.done b{display:block;font-size:46px;font-weight:600;letter-spacing:-.02em}.done small{display:block;font-size:32px;color:#4A4D56;margin-top:6px}.done .cr{color:#1E8A4C;font-weight:500}
.upic{align-self:center;width:520px;margin-bottom:-14px;padding:22px 22px 36px;background:#fff;border:2px solid #16181D;border-radius:22px 22px 0 0;}.upic img{width:100%;display:block;border:1px solid #E5E2DA;border-radius:6px}
.saved{width:100%;padding:12px 30px}.sv{display:flex;align-items:center;gap:26px;padding:28px 0;border-bottom:1px solid #E5E2DA}.sv:last-child{border:0}
.sv img{width:150px;height:105px;object-fit:cover;object-position:top;border:1px solid #D3CFC5;border-radius:8px}.sv span{flex:1;min-width:0}
.sv b{display:block;font-size:34px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sv small{font-size:26px;color:#6D7079}
.sv em{font-style:normal;display:flex;align-items:center;gap:8px;font-size:26px;font-weight:500;color:#1E8A4C;white-space:nowrap}.sv em svg{width:26px}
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
.row b{display:block;font-size:32px;font-weight:600}.row small{font-size:25px;color:#545C73}.row em{font-style:normal;font-size:28px;font-weight:500;color:#545C73;font-variant-numeric:tabular-nums}
.done.sm b{font-size:34px}.done.sm .okc{width:64px;height:64px}.done.sm .okc svg{width:32px}
.glass{background:rgba(16,20,34,.42);-webkit-backdrop-filter:blur(26px);backdrop-filter:blur(26px);border-radius:30px;padding:30px 38px;min-width:600px}
.glass .st i{background:rgba(255,255,255,.16);color:#fff}.glass .st.dim i{border-color:rgba(255,255,255,.6);color:#fff}
.pchat{display:flex;flex-direction:column;gap:16px;max-width:760px}.pchat .me{background:#fff;color:#16181D}
.pchat .rv p{background:rgba(16,20,34,.45);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);font-size:30px;padding:20px 28px;border-radius:26px 26px 26px 8px;-webkit-mask-image:none;mask-image:none}
.foot{margin-top:auto;font-size:32px;font-weight:500;text-shadow:0 1px 14px rgba(0,0,0,.45)}.foot.fc{text-align:center}
.low{margin-top:auto}.low .foot{margin-top:36px}.low h1{margin-top:40px}
.center .c{align-items:center;text-align:center}.center .logo{align-self:flex-start}
.tall{height:1920px;padding:0;color:#fff;background:#3A342E}.tall .ph{filter:none}
.tall:before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgba(12,12,12,var(--s,.5)) 0%,rgba(12,12,12,calc(var(--s,.5)*.62)) 30%,rgba(12,12,12,0) 56%),linear-gradient(0deg,rgba(12,12,12,.35) 0%,rgba(12,12,12,0) 22%)}
.tall.lite{color:#16181D}.tall.lite:before{background:linear-gradient(180deg,rgba(255,255,255,var(--s)) 0%,rgba(255,255,255,calc(var(--s)*.6)) 30%,rgba(255,255,255,0) 56%),linear-gradient(0deg,rgba(12,12,12,.3) 0%,rgba(12,12,12,0) 22%)}
.tall.lite .sh,.tall.lite .ssub{text-shadow:none}
.sc{position:absolute;inset:0;z-index:3;padding:236px 76px 300px;display:flex;flex-direction:column}
.sc>.logo{font-size:40px;gap:12px}
.sh{margin-top:52px;font-size:78px;font-weight:500;line-height:1.08;letter-spacing:-.035em;text-shadow:0 2px 24px rgba(0,0,0,.25);text-wrap:balance}.sh b{font-weight:700}
.sh.big{font-size:104px;line-height:1.02}
.ssub{margin-top:30px;font-size:38px;font-weight:500;line-height:1.38;max-width:860px;text-shadow:0 1px 16px rgba(0,0,0,.3)}
.scard{margin-top:auto;background:#fff;color:#16181D;border-radius:40px;padding:44px 48px;box-shadow:0 30px 70px -24px rgba(0,0,0,.45)}
.sq{font:600 50px/1.3 S;letter-spacing:-.005em}.shi{margin-top:22px;font:400 32px/1.5 M,I;color:#4A4D56;text-wrap:pretty}.smeta{margin-top:26px;font:400 26px S;color:#6D7079}
.sglass{margin-top:22px;background:rgba(18,18,18,.38);-webkit-backdrop-filter:blur(28px);backdrop-filter:blur(28px);border:1px solid rgba(255,255,255,.18);border-radius:32px;padding:28px 40px}
.sglass.gl{background:rgba(255,255,255,.62);color:#16181D;border-color:rgba(255,255,255,.7)}
.flip{transform:rotate(180deg);text-align:center;font-size:28px;opacity:.95}.flip b{display:block;font-size:40px;font-weight:600;letter-spacing:-.02em}
.slist{padding:16px 40px}.slist .sv{padding:30px 0}.slist .sv img{width:170px;height:119px}.slist .sv b{font-size:34px;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.slist .sv small{font-size:26px;display:block;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ask{display:flex;align-items:flex-end;gap:24px;padding:40px 30px 30px 44px}.ask p{flex:1;font-size:48px;font-weight:500;line-height:1.25;letter-spacing:-.02em}
.go{width:76px;height:76px;border-radius:50%;background:#16181D;color:#fff;display:grid;place-items:center;flex:none}.go svg{width:36px}
.reply{display:flex;gap:20px;align-items:flex-start}.reply p{font-size:34px;line-height:1.4}.av{flex:none;margin-top:4px}
.scov{margin-top:auto;align-self:center;width:800px}.scov .cover.big{height:auto;border:0;border-radius:.6em;box-shadow:0 30px 70px -24px rgba(0,0,0,.5)}
h1.mid{margin-top:auto;font-size:100px;font-weight:700;line-height:1;letter-spacing:-.045em;text-shadow:0 2px 30px rgba(0,0,0,.25)}`;
const page = (v, cls = "") => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><div class="p ${v.theme} ${cls}">${v.body}</div></body></html>`;

// headlines shrink until they fit their room (data-fit="max height in px", or 3 lines' worth)
const fit = () => { for (const h of document.querySelectorAll("[data-fit]")) { const max = Number(h.dataset.fit) || parseFloat(getComputedStyle(h).fontSize) * 3.3; let s = parseFloat(getComputedStyle(h).fontSize); while (h.offsetHeight > max && s > 40) h.style.fontSize = `${(s -= 4)}px`; } };

// a story's type takes its colour from the photo behind it: ink on a bright part, white on a darker one with more shade
// the brighter it is; the glass cards the same way
const tone = async () => {
  const ph = document.querySelector(".ph"); if (!ph) return "no photo";
  const img = new Image(); img.src = getComputedStyle(ph).backgroundImage.slice(5, -2); await img.decode();
  const c = document.createElement("canvas"); c.width = 108; c.height = 192; const x = c.getContext("2d"); x.drawImage(img, 0, 0, 108, 192);
  const lum = (els) => { // mean brightness (0–1) of the photo behind these elements
    const r = els.map((e) => e.getBoundingClientRect()), y0 = Math.max(0, Math.floor(Math.min(...r.map((b) => b.top)) / 10)), y1 = Math.ceil(Math.max(...r.map((b) => b.bottom)) / 10);
    const d = x.getImageData(7, y0, 94, Math.max(1, y1 - y0)).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; return s / (d.length / 4);
  };
  const p = document.querySelector(".p"), L = lum([...document.querySelectorAll(".sc>.logo,.sh,.ssub")]);
  if (L > 0.62) { p.classList.add("lite"); p.style.setProperty("--s", String(Math.min(0.4, Math.max(0.15, (0.8 - L) * 1.5)))); }
  else p.style.setProperty("--s", String(Math.min(0.66, Math.max(0.3, 0.3 + (L - 0.3) * 1.1))));
  for (const g of document.querySelectorAll(".sglass")) if (lum([g]) > 0.55) g.classList.add("gl");
  return `headline area ${L.toFixed(2)}${L > 0.62 ? ", ink type" : ""}`;
};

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
  const files = [];
  for (const [i, sl] of (v.slides || [v]).entries()) { // a carousel's slides are id.jpg, id-2.jpg … (as the data service keeps them)
    writeFileSync(`${HERE}.post.html`, page(sl)); // next to node_modules, so the font paths resolve
    await pg.goto(`file://${HERE}.post.html`, { waitUntil: "load" }); await pg.evaluate(() => document.fonts.ready); await pg.evaluate(fit);
    const file = `${out}/${id}${i ? `-${i + 1}` : ""}.jpg`; await pg.screenshot({ path: file, type: "jpeg", quality: 92 }); files.push(file);
  }
  console.log(`${id}: made${files.length > 1 ? ` (${files.length} slides)` : ""}`); return { files, id, caption: v.caption };
}
// the day's story: its kind, or the tip (it needs nothing) when the site or a guide fails
async function makeStory(day, live, out, pg) {
  let { kind, k } = plan(day, SERIES.stories), v;
  for (const tryKind of [kind, "tip"]) {
    if (tryKind !== kind) k = plan(day, SERIES.stories).n;
    const pool = SERIES[tryKind], b = Array.isArray(pool) ? fill(pool[k % pool.length], live) : null;
    try { v = await STORY[tryKind](day, b, k, live); kind = tryKind; break; } catch (e) { console.log(`story-${day} (${tryKind}): ${e.message}`); }
  }
  if (!v) return null;
  const id = `story-${day}`, file = `${out}/${id}.jpg`;
  let bg = ""; // no photo good enough: the same story on a plain warm-dark ground
  const sc = SERIES.scenes[kind]; // kind: the one that worked
  try { bg = `<div class="ph" style="background-image:url(data:image/png;base64,${await shoot(SCENE(sc[Math.floor(dayNo(day) / 7) % sc.length]), SROOM, 1008, 1792, id)})"></div>`; } catch (e) { console.log(`${id}: ${e.message}, no photo`); }
  v = { ...v, theme: "", body: `${bg}<div class="sc">${LOGO(50, "rgba(0,0,0,.3)")}${v.body}</div>` }; // keeps v.note, the upload's caption
  writeFileSync(`${HERE}.post.html`, page(v, "tall"));
  await pg.goto(`file://${HERE}.post.html`, { waitUntil: "load" }); await pg.evaluate(() => document.fonts.ready); await pg.evaluate(fit);
  console.log(`${id}: ${kind}, ${await pg.evaluate(tone)}`);
  await pg.screenshot({ path: file, type: "jpeg", quality: 92 });
  console.log(`${id}: made`); return { file, id, note: v.note };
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
  const NOW = process.env.NOW === "1", storyOnly = process.env.STORY === "1";
  const when = publishAt(); const first = istDay(when);
  const sWhen = process.env.AT ? new Date(process.env.AT).toISOString() : NOW ? when : storyAt(); const sDay = istDay(sWhen); // AT: a one-off time
  let days = storyOnly ? [] : [first], sDays = storyOnly || (!preview && !NOW) ? [sDay] : []; // "post now" posts the post only
  if (preview) { // the next n days, or only the kinds asked for
    const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
    const next = Array.from({ length: preview }, (_, i) => istDay(Date.parse(`${first}T12:00:00Z`) + i * 864e5));
    if (storyOnly) sDays = next; else days = next.filter((d) => !only || only.includes(plan(d, SERIES.week).kind));
  } else {
    const done = ((await (await fetch(`${API}/social/list`, { headers: { "x-sync-key": KEY } })).json()).posts || []).filter((p) => p.status !== "failed").map((p) => p.id);
    if (!NOW && done.some((id) => !id.startsWith("story-") && id.endsWith(`-${first}`))) { console.log(`The post for ${first} is already made.`); days = []; }
    if (!NOW && done.includes(`story-${sDay}`)) { console.log(`The story for ${sDay} is already made.`); sDays = []; }
  }
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const pg = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  const spg = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const day of sDays) {
    const m = await makeStory(day, live, out, spg); if (!m || preview) continue;
    const id = NOW ? `${m.id}-now${Date.now() % 1e5}` : m.id;
    const up = await call("/social/upload", { id, image: readFileSync(m.file).toString("base64"), caption: m.note, publish_at: sWhen });
    if (NTFY) await fetch(NTFY, { method: "POST", headers: { Title: NOW ? "Instagram story going out in ~5 minutes" : `Instagram story, ${new Date(sWhen).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "2-digit" })}`, Tags: "camera", Attach: up.image, Actions: `view, Skip this story, ${up.skip}` }, body: m.note });
    console.log(`${id}: handed over, goes out at ${sWhen}`);
  }
  for (const day of days) {
    const m = await make(day, live, out, pg); if (!m) continue;
    if (preview) { writeFileSync(`${out}/${m.id}.txt`, m.caption); continue; }
    const id = process.env.NOW === "1" ? `${m.id}-now${Date.now() % 1e5}` : m.id;
    const pics = m.files.map((f) => readFileSync(f).toString("base64"));
    const up = await call("/social/upload", { id, image: pics[0], images: pics.length > 1 ? pics : undefined, caption: m.caption, publish_at: when });
    // the heads-up on Ritesh's phone: the picture, the time, and a Skip button
    if (NTFY) await fetch(NTFY, { method: "POST", headers: { Title: process.env.NOW === "1" ? "Instagram post going out in ~5 minutes" : "Today's Instagram post (7:30 pm)", Tags: "camera", Attach: up.image, Actions: `view, Skip this post, ${up.skip}` }, body: m.caption.split("\n")[0] });
    console.log(`${id}: handed over, goes out at ${when}`);
  }
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
