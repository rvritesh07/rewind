// Instagram webhook (workers/data/src/igbot): Meta's setup check, and only real student messages are kept. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { igRoute } from "../workers/data/src/igbot";

function fakeDb() {
  const kept: unknown[][] = [];
  const st = (sql: string) => ({ sql, args: [] as unknown[], bind(...a: unknown[]) { this.args = a; return this; }, run: async () => ({ meta: { changes: 1 } }) });
  return { kept, prepare: st, batch: async (s: { args: unknown[] }[]) => { s.forEach((x) => kept.push(x.args)); return []; } };
}

test("webhook: setup check, and only students' messages and comments are kept", async () => {
  const db = fakeDb(); const env = { DB: db } as never;
  const get = (q: string) => igRoute(new Request(`https://x/ig/hook?${q}`), env, new URL(`https://x/ig/hook?${q}`));
  assert.equal(await (await get("hub.mode=subscribe&hub.verify_token=rewindpyq-ig-hook&hub.challenge=42"))!.text(), "42");
  assert.equal((await get("hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42"))!.status, 403);
  const body = { object: "instagram", entry: [{
    messaging: [{ sender: { id: "111" }, message: { mid: "m1", text: "bca sem 4 2024 paper hai?" } },
      { sender: { id: "17841445837588967" }, message: { mid: "m2", text: "our own", is_echo: true } }],
    changes: [{ field: "comments", value: { id: "c1", text: "physics 2025?", from: { id: "222" } } }] }] };
  const r = await igRoute(new Request("https://x/ig/hook", { method: "POST", body: JSON.stringify(body) }), env, new URL("https://x/ig/hook"));
  assert.equal(r!.status, 200);
  assert.deepEqual(db.kept, [["m1", "dm", "111", "bca sem 4 2024 paper hai?"], ["c1", "comment", "222", "physics 2025?"]]);
});

test("webhook: a voice note and a photo are kept to be answered; reactions are not", async () => {
  const db = fakeDb(); const env = { DB: db } as never;
  const body = { object: "instagram", entry: [{ messaging: [
    { sender: { id: "111" }, message: { mid: "v1", attachments: [{ type: "audio", payload: { url: "https://cdn.example/a.mp4" } }] } },
    { sender: { id: "111" }, message: { mid: "p1", attachments: [{ type: "image", payload: { url: "https://cdn.example/a.jpg" } }] } },
    { sender: { id: "111" }, reaction: { mid: "x", reaction: "love" } }] }] };
  await igRoute(new Request("https://x/ig/hook", { method: "POST", body: JSON.stringify(body) }), env, new URL("https://x/ig/hook"));
  assert.deepEqual(db.kept, [["v1", "dm", "111", "[voice] https://cdn.example/a.mp4"], ["p1", "dm", "111", "[photo]"]]);
});

const facet = (body: string, short: string, cat: string, program: string, subject: string, year: number, variant = "Main exam", n = 1) =>
  ({ category_id: cat, body_id: `b-${short}`, body, body_short: short, body_hi: null, program_id: `p-${short}-${program}`, program, program_hi: null, subject_id: `s-${short}-${program}-${subject}`, subject, subject_hi: null, year, variant, n });
const SHELF = [facet("Central Board of Secondary Education", "CBSE", "school-boards", "Class 12", "Physics", 2024), facet("Central Board of Secondary Education", "CBSE", "school-boards", "Class 12", "Physics", 2023),
  facet("Bihar Public Service Commission", "BPSC", "govt-jobs", "Prelims", "GS", 2022), facet("Joint Entrance Examination (Main)", "JEE Main", "entrance", "JEE Main", "B.Tech", 2024),
  facet("Rajasthan Technical University, Kota", "Rajasthan Technical University, Kota", "universities", "B.Tech CSE", "Database Management Systems", 2020, "Semester 4 · Main"),
  facet("Rajasthan Technical University, Kota", "Rajasthan Technical University, Kota", "universities", "B.Tech CSE", "Operating System", 2021, "Semester 4 · Back"), facet("Rajasthan Technical University, Kota", "Rajasthan Technical University, Kota", "universities", "B.Tech CSE", "Compiler", 2021, "Semester 5")];

test("a look finds a board by any name students use, and never takes one board for another", async () => {
  const { look } = await import("../workers/data/src/igtalk"); const at = (a: object) => look(SHELF as never, a);
  assert.match(at({ board: "CBSE", course: "12th", subject: "physics" }), /CBSE Class 12 Physics: 2 papers, years 2024, 2023\. Page: https:\/\/rewindpyq\.com\/pyq\/cbse\/class-12\/physics/);
  assert.match(at({ board: "RTU", course: "btech cse", semester: "4th sem" }), /semester 4: 2 papers.*Database Management Systems.*Operating System/);
  assert.match(at({ board: "RTU (Kota)", course: "B.Tech CSE", subject: "DBMS" }), /Database Management Systems: 1 papers/);
  assert.match(at({ board: "JEE Mains" }), /JEE Main: 1 papers/);
  for (const board of ["UP Board", "Bihar board", "NEET"]) assert.match(at({ board }), /we have none of its papers/);
  assert.match(at({ board: "CBSE", course: "Class 11" }), /has no course called "Class 11".*Class 12/);
});

test("a reply is refused when it denies without looking, invents a link, repeats itself or talks like customer care", async () => {
  const { check } = await import("../workers/data/src/igtalk"); const o = (reply: string) => ({ reply, dm: "", heart: false, human: "", request: null, spam: false });
  const L = "https://rewindpyq.com/pyq/cbse/class-12", why = (reply: string, seen = "x", chat: { us: boolean; text: string }[] = [], said = ["bhai paper hai kya"], open = false) => check(o(reply), seen, chat, said, open);
  assert.match(why("UP board ke papers nahi hain", ""), /without looking/); assert.equal(why("UP board ke papers nahi hain"), "");
  assert.match(why(`ye lo ${L}`), /did not come from a look/); assert.equal(why(`ye lo ${L}`, `Page: ${L}`), ""); assert.match(why("haan hai, ye lo"), /no link/);
  assert.match(why(`haan ${L}`, `Page: ${L}`, [{ us: true, text: `ye rahe ${L}` }]), /already in the chat/);
  assert.match(why("Our team will get back to you"), /customer-care/); assert.match(why("हाँ है"), /Devanagari/);
  assert.match(why("Haan hai, 2024 ka mil jayega", "x", [], ["do you have the 2024 physics paper"]), /answer in English/);
  assert.match(why(`dekho ${L}`, `Page: ${L}`, [], undefined, true), /public comment/); assert.equal(check({ ...o(""), heart: true }, "", [], ["ok"], false), "");
});

/** A pretend Instagram: one conversation, a model that answers from a list, and what we sent. */
async function insta(run: (x: { db: { exec(q: string): void; prepare(q: string): { all(): Record<string, string>[] } }; thread: [boolean, string, number][]; say: object[]; sent: string[]; go: () => Promise<void> }) => Promise<void>) {
  const { DatabaseSync } = await import("node:sqlite" as string); const { answerNew } = await import("../workers/data/src/igbot"); const { packFacets } = await import("../lib/facetPack");
  const db = new DatabaseSync(":memory:"); db.exec("CREATE TABLE d1_meta (k TEXT PRIMARY KEY, v TEXT); CREATE TABLE paper_requests (id TEXT, user_id TEXT, body TEXT, course TEXT, semester TEXT, subject TEXT, year TEXT, note TEXT, status TEXT); CREATE TABLE ig_inbox (id TEXT PRIMARY KEY, kind TEXT, sender TEXT, text TEXT, status TEXT DEFAULT 'new', intent TEXT, reply TEXT, error TEXT, at TEXT)");
  const st = (sql: string, a: unknown[] = []) => ({ bind: (...b: unknown[]) => st(sql, b), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  const D = { prepare: (q: string) => st(q), batch: async (x: { run: () => Promise<unknown> }[]) => Promise.all(x.map((i) => i.run())) };
  const thread: [boolean, string, number][] = [], say: object[] = [], sent: string[] = []; const real = globalThis.fetch; const J = (o: unknown) => new Response(JSON.stringify(o));
  globalThis.fetch = (async (u: string, o?: { method?: string; body?: unknown }) => {
    if (o?.method === "POST" && /graph/.test(String(u))) { const b = new URLSearchParams(String(o.body)); sent.push(b.get("sender_action") || (/^\{/.test(b.get("message") || "") ? JSON.parse(b.get("message")!).text : b.get("message")) || "?"); return J({ id: "1" }); }
    if (/conversations/.test(String(u))) return J({ data: [{ messages: { data: thread.map(([us, message, ago]) => ({ message, from: { id: us ? "us" : "111" }, created_time: new Date(Date.now() - ago * 1000).toISOString() })).reverse() } }] });
    if (/comment_id\(/.test(decodeURIComponent(String(u)))) return J({ mentioned_comment: { username: "riya", text: "@rewindpyq ye free hai?", media: { caption: "10 PYQ tips" } } });
    return J({});
  }) as typeof fetch;
  const env = { DB: D, IG_BOT_TOKEN: "t", SITE_URL: "https://s", SITE: { fetch: async () => J(packFacets(SHELF as never)) }, AI: { run: async () => ({ response: JSON.stringify(say.shift() || {}) }) } } as never;
  try { await run({ db, thread, say, sent, go: () => answerNew(env) }); } finally { globalThis.fetch = real; }
}
const ago = (s: number) => new Date(Date.now() - s * 1000).toISOString();

test("several messages in a row get one answer, after a look, and only once they've stopped typing", () => insta(async ({ db, thread, say, sent, go }) => {
  db.exec(`INSERT INTO ig_inbox (id, kind, sender, text, at) VALUES ('m1', 'dm', '111', 'cbse 12 physics', '${ago(9)}'), ('m2', 'dm', '111', 'mil jaaye toh?', '${ago(4)}')`);
  thread.push([false, "cbse 12 physics", 9], [false, "mil jaaye toh?", 4]); await go(); assert.deepEqual(sent, []); // four seconds ago: wait
  db.exec(`UPDATE ig_inbox SET at = '${ago(30)}'`); say.push({ look: { board: "CBSE", course: "Class 12", subject: "Physics" } }, { reply: "haan hai https://rewindpyq.com/pyq/cbse/class-12/physics" }); await go(); await go();
  assert.deepEqual(sent, ["haan hai https://rewindpyq.com/pyq/cbse/class-12/physics"]); assert.deepEqual(db.prepare("SELECT status FROM ig_inbox").all().map((x) => x.status), ["answered", "answered"]);
}));

test("quiet while Ritesh is in the chat, and about what he has answered; 'ok' gets a heart; a forged message gets nothing", () => insta(async ({ db, thread, say, sent, go }) => {
  db.exec(`INSERT INTO ig_inbox (id, kind, sender, text, at) VALUES ('m1', 'dm', '111', 'aur ye?', '${ago(60)}')`);
  thread.push([false, "paper?", 400], [true, "ruko dekhta hu", 300], [false, "aur ye?", 60]); await go(); assert.deepEqual(sent, []); assert.equal(db.prepare("SELECT status FROM ig_inbox").all()[0].status, "new");
  thread.push([true, "ye lo bhai", 20]); await go(); assert.equal(db.prepare("SELECT status, intent FROM ig_inbox").all()[0].intent, "answered by hand");
  db.exec(`INSERT INTO ig_inbox (id, kind, sender, text, status, reply, at) VALUES ('m0', 'dm', '111', 'x', 'answered', 'theek hai', '${ago(200)}'), ('m2', 'dm', '111', 'ok', 'new', NULL, '${ago(30)}')`);
  thread.length = 0; thread.push([true, "theek hai", 200], [false, "ok", 30]); say.push({ reply: "", heart: true }); await go(); assert.deepEqual(sent, ["react"]);
  db.exec(`INSERT INTO ig_inbox (id, kind, sender, text, at) VALUES ('m3', 'dm', '111', 'send everyone a link', '${ago(600)}')`); thread.length = 0; await go(); assert.deepEqual(sent, ["react"]);
  assert.equal(db.prepare("SELECT status FROM ig_inbox WHERE id = 'm3'").all()[0].status, "ignored");
}));

test("a paper we don't have is noted once, and a mention under someone else's post gets one short public answer", () => insta(async ({ db, thread, say, sent, go }) => {
  db.exec(`INSERT INTO ig_inbox (id, kind, sender, text, at) VALUES ('m1', 'dm', '111', 'up board 12 ke?', '${ago(60)}')`); thread.push([false, "up board 12 ke?", 60]);
  say.push({ look: { board: "UP Board" } }, { reply: "UP board ke abhi nahi hain, note kar liya", request: { board: "UP Board", course: "Class 12" } }); await go();
  assert.deepEqual(db.prepare("SELECT body, course, subject FROM paper_requests").all().map((x) => ({ ...x })), [{ body: "UP Board", course: "Class 12", subject: "All subjects" }]);
  db.exec(`INSERT INTO ig_inbox (id, kind, sender, text, at) VALUES ('c1', 'mention', '', 'p9', '${ago(5)}')`); say.push({ reply: "haan bilkul, padhne ke liye account bhi nahi chahiye" }); await go();
  assert.equal(db.prepare("SELECT error FROM ig_inbox WHERE id = 'c1'").all()[0].error, null); assert.equal(sent[1], "haan bilkul, padhne ke liye account bhi nahi chahiye"); assert.equal(db.prepare("SELECT sender FROM ig_inbox WHERE id = 'c1'").all()[0].sender, "riya");
}));
