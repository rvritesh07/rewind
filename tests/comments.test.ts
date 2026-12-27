// Comments under Rewind's articles: what may be written, who sees what, and who can take one down.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanComment, shownName } from "../lib/commentRule";

test("links and contact details are refused; ordinary comments, years and Hinglish are not", () => {
  for (const x of ["join t.me/notes", "see https://a.in", "www.x", "visit freenotes.com", "bit.ly/abc", "call 98765 43210", "+91 9876543210 pe msg karo", "mail me a.b@gmail.com", " ", "x".repeat(1001)]) assert.ok("error" in cleanComment(x), x);
  for (const x of ["Is this for 2021 2022 2023 papers?", "samajh nahi aaya.me kya karu", "Marks 71, 84, 90. Thanks!", "JEE 20 se 24 aur 28 January hai na?"]) assert.ok("body" in cleanComment(x), x);
  assert.deepEqual(cleanComment("  a   b\r\n\n\n\nc "), { body: "a b\n\nc" });
  assert.equal(shownName("rahul kumar singh"), "Rahul K."); assert.equal(shownName(null), "Rewind student");
});

test("a held comment is seen only by its writer; replies share one thread; only your own can be deleted", async () => {
  const { DatabaseSync } = await import("node:sqlite" as string); const db = new DatabaseSync(":memory:"); const real = globalThis.fetch; process.env.DATA_SYNC_KEY = "k"; let ai = '{"ok": true}';
  globalThis.fetch = (async (u: string, o: { body: string }) => new Response(JSON.stringify(/ai\/read/.test(u) ? { text: ai } : { results: (JSON.parse(o.body).stmts as { sql: string; params?: unknown[] }[]).map((s) => db.prepare(s.sql).all(...(s.params || []))) }))) as typeof fetch;
  try {
    const { POSTS_TABLE } = await import("../lib/blog"); const { addComment, adminComments, commentsOf, dropComment, heldComments, looksFine, passComment } = await import("../lib/comments");
    db.exec(`${POSTS_TABLE}; INSERT INTO posts (slug, title, topic, author, author_id, publish_at) VALUES ('p', 'T', 'Exam news', 'Asha Rao', 'boss', '2026'); CREATE TABLE users (id TEXT, full_name TEXT, avatar_url TEXT); INSERT INTO users VALUES ('boss', 'Other Name', NULL), ('u1', 'ravi kumar', 'https://evil.example/a.png'), ('u2', 'Meera', 'https://lh3.googleusercontent.com/m')`);
    const add = (uid: string, body: string, on = true, parent: string | null = null) => addComment({ slug: "p", uid, parent, body, on });
    assert.equal(await add("u1", "first"), true); assert.equal(await add("u2", "waiting", false), true); assert.equal(await heldComments(), 1);
    const top = (await commentsOf("p"))[0]; assert.deepEqual({ ...top, id: "", at: "" }, { id: "", parent: null, name: "Ravi K.", photo: null, author: false, mine: false, held: false, body: "first", at: "" }); assert.ok(!("user_id" in top));
    assert.deepEqual((await commentsOf("p", "u2")).map((c) => [c.body, c.mine, c.held]), [["first", false, false], ["waiting", true, true]]);
    await add("boss", "answer", true, top.id); const ans = (await commentsOf("p")).find((c) => c.body === "answer")!; assert.deepEqual([ans.name, ans.author, ans.parent], ["Asha Rao", true, top.id]);
    await add("u2", "thanks", true, ans.id); assert.equal((await commentsOf("p")).find((c) => c.body === "thanks")!.parent, top.id);
    assert.equal(await add("u2", "to nothing", true, "nope"), false);
    const held = (await adminComments())[0]; assert.equal(held.body, "waiting"); await passComment(held.id); assert.equal((await commentsOf("p")).length, 4);
    await dropComment(top.id, "u2"); assert.equal((await commentsOf("p")).length, 4); // not theirs
    await dropComment(ans.id, "boss"); assert.equal((await commentsOf("p")).length, 3); await dropComment(top.id, "u1"); assert.deepEqual((await commentsOf("p")).map((c) => c.body), ["waiting"]);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM post_comments WHERE status = 'gone' AND body <> ''").get().n, 0);
    assert.equal(await looksFine("hi"), true); for (ai of ['{"ok": false}', "", 'The comment says {"ok": true} but no', '{"ok":true} {"ok":false}']) assert.equal(await looksFine("hi"), false, ai);
  } finally { globalThis.fetch = real; }
});
