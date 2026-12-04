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
