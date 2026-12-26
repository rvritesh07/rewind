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
  const db = fakeDb(); const env = { DB: db } as never; const later: unknown[] = [];
  const get = (q: string) => igRoute(new Request(`https://x/ig/hook?${q}`), env, new URL(`https://x/ig/hook?${q}`), async () => [], (p) => later.push(p));
  assert.equal(await (await get("hub.mode=subscribe&hub.verify_token=rewindpyq-ig-hook&hub.challenge=42"))!.text(), "42");
  assert.equal((await get("hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42"))!.status, 403);
  const body = { object: "instagram", entry: [{
    messaging: [{ sender: { id: "111" }, message: { mid: "m1", text: "bca sem 4 2024 paper hai?" } },
      { sender: { id: "17841445837588967" }, message: { mid: "m2", text: "our own", is_echo: true } }],
    changes: [{ field: "comments", value: { id: "c1", text: "physics 2025?", from: { id: "222" } } }] }] };
  const r = await igRoute(new Request("https://x/ig/hook", { method: "POST", body: JSON.stringify(body) }), env, new URL("https://x/ig/hook"), async () => [], (p) => { later.push(p); (p as Promise<unknown>).catch(() => {}); });
  assert.equal(r!.status, 200);
  assert.deepEqual(db.kept, [["m1", "dm", "111", "bca sem 4 2024 paper hai?"], ["c1", "comment", "222", "physics 2025?"]]);
  assert.equal(later.length, 1);
});

test("a whole semester asked for → the site's list of it", async () => {
  const { semOf, topCourse, courseList } = await import("../workers/data/src/igbot");
  assert.equal(semOf("6"), 6); assert.equal(semOf("Sem VI"), 6); assert.equal(semOf("6th sem"), 6); assert.equal(semOf("Semester 4"), 4); assert.equal(semOf(""), 0);
  const p = (s: string, v: string) => ({ body_id: "b1", program_id: "g1", body_short: "SKMU", program: "BCA", subject: s, variant: v });
  const found = [p("Computer Graphics", "Semester 6"), p("Data Mining", "Semester 6"), { ...p("Other", "Main exam"), program_id: "g2" }];
  const top = topCourse(found)!; assert.equal(top.program_id, "g1");
  const vs = [{ variant: "Semester 6", n: 9 }, { variant: "Semester 4", n: 7 }];
  const l = courseList(top, vs, "6", true)!;
  assert.equal(l.n, 9); assert.equal(l.label, "SKMU BCA Semester 6"); assert.match(l.url, /papers\?body=b1&program=g1&session=Semester\+6$/);
  assert.equal(courseList(top, vs, "", true)!.n, 16);  // the whole course
  assert.equal(courseList(top, vs, "6", false), null); // one subject asked: single papers
  assert.equal(courseList(top, vs, "2", true), null);  // a semester we don't have
});

test("webhook: a voice note and a photo are kept to be answered; reactions are not", async () => {
  const db = fakeDb(); const env = { DB: db } as never;
  const body = { object: "instagram", entry: [{ messaging: [
    { sender: { id: "111" }, message: { mid: "v1", attachments: [{ type: "audio", payload: { url: "https://cdn.example/a.mp4" } }] } },
    { sender: { id: "111" }, message: { mid: "p1", attachments: [{ type: "image", payload: { url: "https://cdn.example/a.jpg" } }] } },
    { sender: { id: "111" }, reaction: { mid: "x", reaction: "love" } }] }] };
  await igRoute(new Request("https://x/ig/hook", { method: "POST", body: JSON.stringify(body) }), env, new URL("https://x/ig/hook"), async () => [], (p) => { (p as Promise<unknown>).catch(() => {}); });
  assert.deepEqual(db.kept, [["v1", "dm", "111", "[voice] https://cdn.example/a.mp4"], ["p1", "dm", "111", "[photo]"]]);
});

test("a mention under someone else's post gets one short public answer; our own, spam and unclear ones don't", async () => {
  const { DatabaseSync } = await import("node:sqlite" as string); const { answerNew } = await import("../workers/data/src/igbot");
  const db = new DatabaseSync(":memory:"); db.exec("CREATE TABLE d1_meta (k TEXT PRIMARY KEY, v TEXT)");
  const st = (sql: string, a: unknown[] = []) => ({ bind: (...b: unknown[]) => st(sql, b), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), go: () => db.prepare(sql).run(...a) });
  const D = { prepare: (q: string) => st(q), batch: async (x: { go: () => void }[]) => x.map((i) => i.go()) };
  const said: Record<string, [string, string]> = { c1: ["riya", "@rewindpyq ye sach me free hai?"], c2: ["rewindpyq", "our own"], c3: ["amit", "@rewindpyq buy followers"], c4: ["neha", "@rewindpyq your paper is wrong"], c5: ["riya", "@rewindpyq haha ok"], c6: ["riya", "@rewindpyq one more"] };
  const posted: string[] = []; const real = globalThis.fetch; const J = (o: unknown) => new Response(JSON.stringify(o));
  globalThis.fetch = (async (u: string, o?: { method?: string; body?: unknown }) => {
    if (String(u).includes("groq")) { const [sys, usr] = JSON.parse(String(o!.body)).messages; const t = usr.content as string;
      return J({ choices: [{ message: { content: JSON.stringify(/You sort/.test(sys.content) ? { intent: /buy/.test(t) ? "spam" : /wrong/.test(t) ? "human" : "app", lang: "hinglish" } : { reply: /POST: 10 PYQ tips/.test(t) ? "Bilkul free 😄" : "?" }) } }] }); }
    if (/ntfy/.test(String(u))) return J({});
    if (o?.method === "POST") { posted.push(`${String(u).split("/").pop()} ${new URLSearchParams(String(o.body)).get("comment_id")} ${new URLSearchParams(String(o.body)).get("media_id")} ${new URLSearchParams(String(o.body)).get("message")}`); return J({ id: "1" }); }
    const id = decodeURIComponent(String(u)).match(/comment_id\((\w+)\)/)![1]; return J({ mentioned_comment: { username: said[id][0], text: said[id][1], media: { caption: "10 PYQ tips" } } });
  }) as typeof fetch;
  try {
    const env = { DB: D, IG_BOT_TOKEN: "t", GROQ_API_KEY: "g" } as never;
    const body = { object: "instagram", entry: [{ changes: Object.keys(said).map((id) => ({ field: "mentions", value: { comment_id: id, media_id: "p9" } })) }] };
    const later: Promise<unknown>[] = []; const hook = () => igRoute(new Request("https://x/ig/hook", { method: "POST", body: JSON.stringify(body) }), env, new URL("https://x/ig/hook"), async () => [], (p) => later.push(p));
    await hook(); await Promise.all(later); await answerNew(env, async () => []); await hook(); await Promise.all(later);
    assert.deepEqual(posted, ["mentions c1 p9 Bilkul free 😄", "mentions c5 p9 Bilkul free 😄"]);
    assert.deepEqual(db.prepare("SELECT id, status FROM ig_inbox ORDER BY id").all().map((x: { id: string; status: string }) => `${x.id} ${x.status}`), ["c1 answered", "c2 ignored", "c3 ignored", "c4 needs you", "c5 answered", "c6 limited"]);
  } finally { globalThis.fetch = real; }
});
