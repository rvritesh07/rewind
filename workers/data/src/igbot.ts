// Rewind's Instagram helper: answers students' DMs and comments on @rewindpyq by itself, from Rewind's real data.
//   GET  /ig/hook   Meta's one-time check when the webhook is set up (echoes hub.challenge for our verify token)
//   POST /ig/hook   Meta tells us about a new DM or comment → kept in D1 (ig_inbox), answered right away
// Nothing in a webhook is trusted: before answering, the message or comment is read back from Instagram's API with our
// own key, so a forged call can't make us message anyone. (That's why we don't need the Meta app secret.)
// What to say is worked out in src/igtalk.ts (reads the chat, looks on Rewind, writes one message). Here: when to answer.
//   DM: a minute timer picks up what's new. Messages sent one after another get ONE answer; if Ritesh has typed in that chat
//   himself, the helper keeps quiet for half an hour and drops anything he has answered; a bare "ok" gets a heart.
//   Comment on our post: a short public reply, with the page in a DM when there is one. A mention under someone else's
//   post (Instagram has no way to comment on strangers' posts by itself): one short public answer, at most 2 an hour to one
//   person and 30 a day. Whatever only Ritesh can solve, or no good answer was found for: his phone gets a notification.
// Limits: Instagram lets us reply within 24 h of the student's message, one private DM per comment. `paused` in d1_meta
// 'igbot' (a signed link in every notification) stops all replies.
import { ask, chatty, type AiEnv } from "./ai";
import { ntfy } from "./ntfy";
import { think, type Out, type Turn } from "./igtalk";
import { unpackFacets } from "../../../lib/facetPack";
import type { Facet } from "../../../lib/types";

export interface BotEnv extends AiEnv { SYNC_KEY?: string; IG_ACCESS_TOKEN?: string; IG_BOT_TOKEN?: string; SITE: { fetch(u: string): Promise<Response> }; SITE_URL: string }
type Row = Record<string, unknown>;
const IG = "17841445837588967"; // @rewindpyq
const GRAPH = "https://graph.facebook.com/v23.0";
const IGRAPH = "https://graph.instagram.com/v23.0"; // for keys made with Instagram login
const BASE = "https://rewind-data.rkritesh2580.workers.dev";
const VERIFY = "rewindpyq-ig-hook"; // not a secret: Meta echoes it back once when the webhook is set up
const TABLE = "CREATE TABLE IF NOT EXISTS ig_inbox (id TEXT PRIMARY KEY, kind TEXT NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', intent TEXT, reply TEXT, error TEXT, at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))";
const PER_HOUR = 20, MENTIONS_HOUR = 2, MENTIONS_DAY = 30;
const BURST = 12_000, HANDS_OFF = 30 * 60_000, DAY = 20 * 3600_000; // wait for the next line of a burst · stay out of a chat Ritesh is typing in · Instagram's window
const VOICE = "[voice] ", PHOTO = "[photo]", STORY = "[story] "; // how a voice note / photo / story reply is kept in ig_inbox until it's answered

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
async function sig(key: string, what: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(what)))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function graph(env: BotEnv, path: string, params: Record<string, string> = {}, method = "GET", token?: string, host = GRAPH) {
  const q = new URLSearchParams({ ...params, access_token: token || botKey(env) });
  const r = await fetch(method === "GET" ? `${host}/${path}?${q}` : `${host}/${path}`, method === "GET" ? {} : { method, body: q });
  const j = (await r.json().catch(() => ({}))) as Row & { error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.message || `HTTP ${r.status}`);
  return j;
}
const botKey = (env: BotEnv) => (env.IG_BOT_TOKEN || env.IG_ACCESS_TOKEN || "").trim();
/** The same call by each route Meta offers, until one works: our key on the Facebook and the Instagram API, then the
 *  linked Facebook Page's key (keys made with Facebook login). The first error is kept if none works. */
async function anyWay(env: BotEnv, path: (who: string) => string, params: Record<string, string>, method = "GET") {
  const errs: string[] = [];
  for (const host of [GRAPH, IGRAPH]) {
    try { return await graph(env, path(IG), params, method, undefined, host); } catch (e) { errs.push((e as Error).message); }
  }
  try { const p = await pageOf(env); return await graph(env, path(p.id), params, method, p.token); } catch (e) { errs.push((e as Error).message); }
  throw new Error(errs.join(" | ").slice(0, 300));
}
// Messages go out through the Facebook Page linked to @rewindpyq, with the Page's own key (asked for with ours)
let page: { id: string; token: string } | null = null;
async function pageOf(env: BotEnv) {
  if (page) return page;
  const j = await graph(env, "me/accounts", { fields: "id,access_token,instagram_business_account" });
  const p = ((j.data as Row[]) || []).find((x) => (x.instagram_business_account as Row | undefined)?.id === IG);
  if (!p) throw new Error("no Facebook Page linked to @rewindpyq");
  return (page = { id: String(p.id), token: String(p.access_token) });
}
const notify = (title: string, body: string, actions?: string) =>
  ntfy({ headers: { Title: title, Tags: "speech_balloon", ...(actions ? { Actions: actions } : {}) }, body: body.slice(0, 900) });

export async function igRoute(req: Request, env: BotEnv, url: URL): Promise<Response | null> {
  if (!url.pathname.startsWith("/ig/")) return null;
  if (url.pathname === "/ig/hook" && req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === VERIFY;
    return new Response(ok ? url.searchParams.get("hub.challenge") || "" : "no", { status: ok ? 200 : 403 });
  }
  if (url.pathname === "/ig/hook" && req.method === "POST") {
    const b = (await req.json().catch(() => null)) as { object?: string; entry?: Row[] } | null;
    if (!b || b.object !== "instagram" || !Array.isArray(b.entry)) return new Response("ok");
    const items: { id: string; kind: string; sender: string; text: string }[] = [];
    for (const e of b.entry.slice(0, 20)) {
      for (const m of ((e.messaging as Row[]) || []).slice(0, 20)) {
        const msg = m.message as Row | undefined; const from = String((m.sender as Row | undefined)?.id || "");
        if (!msg?.mid || msg.is_echo || from === IG) continue;
        // a voice note is written out (transcribed) before answering; a photo gets a "please type it" reply
        const att = ((msg.attachments as Row[]) || [])[0]; const url = String((att?.payload as Row | undefined)?.url || "");
        const text = typeof msg.text === "string" && msg.text.trim() ? msg.text.slice(0, 1000)
          : att?.type === "audio" && /^https:\/\//.test(url) ? `${VOICE}${url}`.slice(0, 1000) : att?.type === "image" ? PHOTO : "";
        const story = String(((msg.reply_to as Row | undefined)?.story as Row | undefined)?.id || ""); // "A" means nothing without the story it answers
        if (text) items.push({ id: String(msg.mid).slice(0, 200), kind: "dm", sender: from, text: /^\d+$/.test(story) && text === msg.text ? `${STORY}${story} ${text}` : text });
      }
      for (const c of ((e.changes as Row[]) || []).slice(0, 20)) {
        const v = c.value as Row | undefined; const from = String((v?.from as Row | undefined)?.id || "");
        // a mention says only where it is (no text, no name): both are read from Instagram before answering
        if (c.field === "mentions" && [v?.media_id, v?.comment_id ?? "0"].every((x) => /^\w+$/.test(String(x)))) items.push({ id: String(v!.comment_id || v!.media_id).slice(0, 200), kind: "mention", sender: "", text: String(v!.media_id).slice(0, 200) });
        if (c.field !== "comments" || !v?.id || from === IG || typeof v.text !== "string") continue;
        items.push({ id: String(v.id).slice(0, 200), kind: "comment", sender: from, text: v.text.slice(0, 1000) });
      }
    }
    if (items.length) {
      await env.DB.prepare(TABLE).run();
      await env.DB.batch(items.map((i) => env.DB.prepare("INSERT INTO ig_inbox (id, kind, sender, text) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING").bind(i.id, i.kind, i.sender, i.text)));
    }
    return new Response("ok"); // only kept here; the minute timer answers (answerNew), so a burst of messages gets one reply
  }
  if (url.pathname === "/ig/pause" && req.method === "GET") { // the stop / start link in Ritesh's notifications
    const on = url.searchParams.get("on") === "1";
    if (!env.SYNC_KEY || url.searchParams.get("s") !== (await sig(env.SYNC_KEY, `igbot:${on ? "on" : "off"}`))) return new Response("This link isn't valid.", { status: 403 });
    await env.DB.prepare("INSERT INTO d1_meta (k, v) VALUES ('igbot', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(on ? "on" : "paused").run();
    return new Response(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font:18px system-ui;padding:40px;text-align:center">${on ? "The Instagram helper is answering again." : "Paused. The Instagram helper won't answer anyone until you turn it back on."}</body>`, { headers: { "content-type": "text/html; charset=utf-8" } });
  }
  if (url.pathname === "/ig/log" && req.method === "GET") { // for checking: the last messages and what was answered
    if (!env.SYNC_KEY || req.headers.get("x-sync-key") !== env.SYNC_KEY) return json({ error: "unauthorized" }, 401);
    await env.DB.prepare(TABLE).run();
    return json({ items: (await env.DB.prepare("SELECT id, kind, status, intent, text, reply, error, at FROM ig_inbox ORDER BY at DESC LIMIT 50").all()).results || [] });
  }
  return json({ error: "not found" }, 404);
}

/** Where we were mentioned, read back from Instagram: who, what they wrote, and the post's caption. */
async function mentionOf(env: BotEnv, id: string, mediaId: string): Promise<{ who: string; text: string; post: string }> {
  if (id === mediaId) { // in a post's caption
    const m = (await anyWay(env, (who) => who, { fields: `mentioned_media.media_id(${mediaId}){caption,username}` })).mentioned_media as Row | undefined;
    return { who: String(m?.username || ""), text: String(m?.caption || ""), post: "" };
  }
  const c = (await anyWay(env, (who) => who, { fields: `mentioned_comment.comment_id(${id}){text,username,media{caption}}` })).mentioned_comment as Row | undefined;
  return { who: String(c?.username || ""), text: String(c?.text || ""), post: String((c?.media as Row | undefined)?.caption || "").slice(0, 600) };
}

/** Our conversation with this person, oldest first, read from Instagram: what was really said, by them, by us and by Ritesh. */
type Msg = { us: boolean; text: string; at: number };
async function threadOf(env: BotEnv, sender: string): Promise<Msg[]> {
  const j = await anyWay(env, (who) => `${who}/conversations`, { platform: "instagram", user_id: sender, fields: "messages.limit(25){id,message,from,attachments,created_time}" });
  return ((j.data as Row[]) || []).flatMap((c) => ((c.messages as Row | undefined)?.data as Row[]) || [])
    .map((x) => ({ us: String((x.from as Row | undefined)?.id) !== sender, text: String(x.message || "").trim(), at: Date.parse(String(x.created_time)) || 0 })).sort((a, b) => a.at - b.at);
}
/** A voice note written out by Cloudflare's speech-to-text (Whisper); "" if it can't be heard. */
async function transcribe(env: BotEnv, url: string) {
  if (!env.AI || !/^https:\/\/[\w.-]+\.(fbsbx|fbcdn|cdninstagram)\.(com|net)\//.test(url)) return "";
  const r = await fetch(url); if (!r.ok) return "";
  const buf = new Uint8Array(await r.arrayBuffer()); if (buf.length > 10_000_000) return "";
  let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const out = (await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: btoa(bin) }).catch(() => null)) as { text?: string } | null;
  return String(out?.text || "").trim().slice(0, 1000);
}

// The site's catalogue, kept half an hour: every look the helper takes is answered from it, with no database reads
let shelf: { at: number; all: Facet[] } | null = null;
async function catalogue(env: BotEnv) {
  if (shelf && Date.now() - shelf.at < 30 * 60_000) return shelf.all;
  const all = await env.SITE.fetch(`${env.SITE_URL}/api/catalog`).then(async (r) => (r.ok ? unpackFacets((await r.json()) as never) : [])).catch(() => [] as Facet[]);
  if (all.length) shelf = { at: Date.now(), all };
  if (!shelf) throw new Error("the catalogue can't be read");
  return shelf.all;
}
const say = (env: BotEnv) => async (system: string, user: string) => {
  const m = [{ role: "system" as const, content: system }, { role: "user" as const, content: user }];
  return (await chatty(env, m, 0.7)) || (await ask(env, m, 1500)).data;
};
const flat = (t: string) => t.replace(/\s+/g, " ").trim();
type Item = { id: string; kind: string; sender: string; text: string; at: string };

/** The minute timer: answers what's waiting, one person at a time. */
export async function answerNew(env: BotEnv) {
  if (!botKey(env)) return;
  const list = (await env.DB.prepare("SELECT id, kind, sender, text, at FROM ig_inbox WHERE status = 'new' AND at > ? ORDER BY at LIMIT 40").bind(new Date(Date.now() - DAY).toISOString()).all<Item>().catch(() => null))?.results || [];
  if (!list.length) return;
  const state = await env.DB.prepare("SELECT v FROM d1_meta WHERE k = 'igbot'").first<{ v: string }>().catch(() => null);
  if (state?.v === "paused") return;
  const people = new Map<string, Item[]>();
  for (const m of list) { const k = m.kind === "dm" ? `dm ${m.sender}` : m.id; people.set(k, [...(people.get(k) || []), m]); }
  for (const items of people.values()) {
    const last = items[items.length - 1]; const set = (status: string, more: { intent?: string; reply?: string; error?: string } = {}) => env.DB.batch(items.map((m) =>
      env.DB.prepare("UPDATE ig_inbox SET status = ?, intent = ?, reply = ?, error = ? WHERE id = ?").bind(status, more.intent ?? null, m === last ? more.reply ?? null : null, more.error ?? null, m.id)));
    try {
      if (last.kind === "dm") await answerDm(env, items, set); else await answerPublic(env, last, set);
    } catch (e) {
      const why = (e as Error).message.slice(0, 300); await set("failed", { error: why });
      if (last.kind === "dm") await tell(env, "Instagram DM wasn't answered", `${items.map((m) => m.text).join("\n").slice(0, 500)}\n(${why.slice(0, 120)})`);
    }
  }
}
type Done = (status: string, more?: { intent?: string; reply?: string; error?: string }) => Promise<unknown>;
/** Takes these messages for this run, so two runs never answer the same one. */
const claim = async (env: BotEnv, items: Item[]) => (await env.DB.batch(items.map((m) => env.DB.prepare("UPDATE ig_inbox SET status = 'working' WHERE id = ? AND status = 'new'").bind(m.id)))).every((r) => r.meta.changes);
const tell = async (env: BotEnv, title: string, body: string) => {
  const pause = env.SYNC_KEY ? `, view, Pause the helper, ${BASE}/ig/pause?on=0&s=${await sig(env.SYNC_KEY, "igbot:off")}` : "";
  await notify(title, body, `view, Open Instagram, https://www.instagram.com/direct/inbox/${pause}`).catch(() => undefined);
};
/** What came with the answer: a paper to look for, something for Ritesh. */
async function asides(env: BotEnv, o: Out, who: string, said: string) {
  const q = o.request;
  if (q && (q.subject || q.course || q.board)) await env.DB.prepare("INSERT INTO paper_requests (id, user_id, body, course, semester, subject, year, note, status) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, 'open')")
    .bind(crypto.randomUUID(), q.board || "?", q.course || null, q.semester || null, q.subject || "All subjects", q.year || null, `From Instagram ${who}: ${said}`.slice(0, 500)).run().catch((e) => console.error("ig request", (e as Error).message));
  if (o.human) await tell(env, "Instagram needs you", `${o.human}\n${who}: ${said}`);
}

async function answerDm(env: BotEnv, items: Item[], set: Done) {
  const sender = items[0].sender, last = items[items.length - 1];
  if (Date.now() - Date.parse(last.at) < BURST) return; // they may still be typing
  // the conversation itself, not the webhook, says what was written: a forged call has nothing to show here
  const thread = await threadOf(env, sender); const lastOurs = thread.map((m) => m.us).lastIndexOf(true); const fresh = thread.slice(lastOurs + 1);
  // Instagram can take a moment to list a message it just told us about
  if (!thread.some((m) => !m.us && m.at > Date.parse(items[0].at) - 90_000) && Date.now() - Date.parse(last.at) < 5 * 60_000) return;
  if (!fresh.length) { if (await claim(env, items)) await set("ignored", { intent: lastOurs >= 0 ? "answered by hand" : undefined }); return; }
  const mine = new Set(((await env.DB.prepare("SELECT reply FROM ig_inbox WHERE sender = ? AND reply IS NOT NULL ORDER BY at DESC LIMIT 25").bind(sender).all<{ reply: string }>()).results || []).flatMap((r) => [r.reply, r.reply.split(" | DM: ")[1] || ""]).map(flat));
  if (lastOurs >= 0 && !mine.has(flat(thread[lastOurs].text)) && Date.now() - thread[lastOurs].at < HANDS_OFF) return; // Ritesh is in this chat: left for him, looked at again next minute
  if (!(await claim(env, items))) return;
  const hour = await env.DB.prepare("SELECT COUNT(*) AS n FROM ig_inbox WHERE sender = ? AND reply IS NOT NULL AND at > ?").bind(sender, new Date(Date.now() - 3600_000).toISOString()).first<{ n: number }>();
  if ((hour?.n || 0) >= PER_HOUR) return set("limited");
  // a voice note is written out; a photo or a shared post has no words
  const media = items.filter((m) => m.text.startsWith(VOICE) || m.text === PHOTO); const said: string[] = [];
  for (const m of fresh) {
    const x = m.text ? null : media.shift();
    if (m.text) said.push(m.text);
    else if (x?.text.startsWith(VOICE)) { const t = await transcribe(env, x.text.slice(VOICE.length)); said.push(t ? `(voice note) ${t}` : "(a voice note that couldn't be heard: ask them to type it)"); }
    else said.push(x ? "(a photo, which you can't see: ask what it says, if it matters)" : "(shared a post or sticker, which you can't see)");
  }
  const chat: Turn[] = thread.slice(0, lastOurs + 1).map((m) => ({ us: m.us, text: m.text || "(photo or voice note)" }));
  const story = [...items].reverse().find((m) => m.text.startsWith(STORY))?.text.slice(STORY.length).split(" ")[0];
  const asked = story ? await env.DB.prepare("SELECT caption FROM social_posts WHERE media_id = ?").bind(story).first<{ caption: string }>().catch(() => null) : null;
  const o = await think(say(env), await catalogue(env), chat, said, asked ? { note: `they are answering your Instagram story, a fun question, no paper needed: ${asked.caption}` } : {}); const all = said.join("\n");
  if (!o) { await tell(env, "Instagram DM needs you", all); return set("needs you"); }
  if (o.spam) return set("ignored", { intent: "spam" });
  if (o.reply) await anyWay(env, (who) => `${who}/messages`, { recipient: JSON.stringify({ id: sender }), message: JSON.stringify({ text: o.reply }) }, "POST");
  else if (o.heart) await anyWay(env, (who) => `${who}/messages`, { recipient: JSON.stringify({ id: sender }), sender_action: "react", payload: JSON.stringify({ message_id: last.id, reaction: "love" }) }, "POST").catch((e) => console.error("ig heart", (e as Error).message));
  await set("answered", { intent: o.human ? "human" : o.reply ? "chat" : "heart", reply: o.reply || undefined });
  await asides(env, o, "DM", all);
}

async function answerPublic(env: BotEnv, m: Item, set: Done) {
  if (!(await claim(env, [m]))) return;
  const mention = m.kind === "mention" ? await mentionOf(env, m.id, m.text) : null, mediaId = m.text; let who = m.sender, text: string, post = "";
  if (mention) { // the log and the limits go by who wrote it
    if (!mention.text || !mention.who || mention.who === "rewindpyq") return set("ignored");
    who = mention.who; text = mention.text.slice(0, 1000); post = mention.post;
    await env.DB.prepare("UPDATE ig_inbox SET sender = ?, text = ? WHERE id = ?").bind(who, text, m.id).run();
    const n = await env.DB.prepare("SELECT COUNT(*) AS day, SUM(sender = ? AND at > ?) AS hour FROM ig_inbox WHERE kind = 'mention' AND status = 'answered' AND at > ?")
      .bind(who, new Date(Date.now() - 3600_000).toISOString(), new Date(Date.now() - 86400_000).toISOString()).first<{ day: number; hour: number | null }>();
    if ((n?.day || 0) >= MENTIONS_DAY || (n?.hour || 0) >= MENTIONS_HOUR) return set("limited");
  } else { // read back from Instagram: it's real, it's theirs, and this is what it says
    const c = await anyWay(env, () => m.id, { fields: "text,from,media{caption}" }); text = String(c.text || "").slice(0, 1000);
    if (!text || String((c.from as Row | undefined)?.id || "") !== m.sender) return set("ignored");
    post = String((c.media as Row | undefined)?.caption || "").slice(0, 600);
  }
  const before = ((await env.DB.prepare("SELECT text, reply FROM ig_inbox WHERE sender = ? AND id <> ? AND reply IS NOT NULL ORDER BY at DESC LIMIT 3").bind(who, m.id).all<{ text: string; reply: string }>()).results || []).reverse();
  const o = await think(say(env), await catalogue(env), before.flatMap((b) => [{ us: false, text: b.text }, { us: true, text: b.reply }]), [text.replace(/@rewindpyq\b/gi, "").trim() || "(only tagged us)"], { open: mention ? "mention" : "comment", post });
  if (!o) return set("needs you"); // in public, silence beats a wrong reply
  if (o.spam) return set("ignored", { intent: "spam" });
  if (o.human) { await asides(env, o, mention ? `@${who}` : "comment", text); if (mention) return set("needs you", { intent: "human" }); }
  if (o.dm) await anyWay(env, (w) => `${w}/messages`, { recipient: JSON.stringify({ comment_id: m.id }), message: JSON.stringify({ text: o.dm }) }, "POST");
  if (o.reply) await (mention ? anyWay(env, (w) => `${w}/mentions`, { media_id: mediaId, message: o.reply, ...(m.id !== mediaId ? { comment_id: m.id } : {}) }, "POST") : anyWay(env, () => `${m.id}/replies`, { message: o.reply }, "POST"));
  await set("answered", { intent: o.human ? "human" : "chat", reply: [o.reply, o.dm].filter(Boolean).join(" | DM: ") || undefined });
  if (!o.human) await asides(env, o, mention ? `@${who}` : "comment", text);
}

/** Every hour from the cron: make sure @rewindpyq sends us its messages and comments (cheap, and repairs itself). */
export async function igSubscribe(env: BotEnv) {
  if (!botKey(env)) return;
  await anyWay(env, (who) => `${who}/subscribed_apps`, { subscribed_fields: "messages,comments,mentions" }, "POST")
    .catch(() => anyWay(env, (who) => `${who}/subscribed_apps`, { subscribed_fields: "messages,comments,feed" }, "POST"))
    .catch(() => anyWay(env, (who) => `${who}/subscribed_apps`, { subscribed_fields: "messages,comments" }, "POST"));
}
