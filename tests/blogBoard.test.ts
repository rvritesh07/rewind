// What the writing board saves (lib/blog): kept apart from blog.test.ts because the tables are made once per run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPost, type Post } from "../lib/blogPost";

const good = { title: "How to revise in a week", description: "A plan for the last seven days before an exam, hour by hour.", body: "word ".repeat(320), image: "/blog/six-weeks-to-boards.jpg", alt: "", author: "Asha Rao", topic: "Study skills", status: "on", publish_at: "2027-01-05T18:30:00+05:30" };

test("the board: a draft saves itself, never over someone else's words; changes to a live article wait; history, claps and counts", async () => {
  const { DatabaseSync } = await import("node:sqlite" as string); const db = new DatabaseSync(":memory:"); const real = globalThis.fetch; process.env.DATA_SYNC_KEY = "k";
  globalThis.fetch = (async (_u: string, o: { body: string }) => { try { return new Response(JSON.stringify({ results: (JSON.parse(o.body).stmts as { sql: string; params?: unknown[] }[]).map((s) => db.prepare(s.sql).all(...(s.params || []))) })); } catch (e) { return new Response(JSON.stringify({ error: (e as Error).message }), { status: 500 }); } }) as typeof fetch;
  try {
    db.exec("CREATE TABLE auth_keys (k TEXT PRIMARY KEY, v TEXT); INSERT INTO auth_keys VALUES ('session', '" + "a".repeat(64) + "'); CREATE TABLE users (id TEXT, avatar_url TEXT); CREATE TABLE posts (slug TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', alt TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', publish_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), author TEXT NOT NULL DEFAULT '', author_id TEXT NOT NULL DEFAULT ''); INSERT INTO posts (slug, title, topic, status, publish_at) VALUES ('older', 'From before', 'Exam news', 'on', '2026')"); // the live table as it was, without the new columns
    const B = await import("../lib/blog"); const p = cleanPost(good) as Post;
    const old = (await B.onePost("older"))!; assert.deepEqual([old.ai, old.talk, old.ready, old.seo_title], [1, 1, 0, ""]); // articles from before keep their note and comments
    await B.savePost({ ...p, slug: "draft-0a1b2c3d", status: "draft", author_id: "u1", ai: 0 }, true); const at = (await B.onePost("draft-0a1b2c3d"))!.updated_at; const wait = () => new Promise((r) => setTimeout(r, 5));
    await wait(); const next = await B.saveDraft({ ...p, slug: "draft-0a1b2c3d", body: "mine" }, at); assert.ok(next); assert.equal(await B.saveDraft({ ...p, slug: "draft-0a1b2c3d", body: "theirs" }, at), null); assert.equal((await B.onePost("draft-0a1b2c3d"))!.body, "mine");
    assert.equal(await B.moveDraft("draft-0a1b2c3d", "older"), false); assert.equal(await B.moveDraft("draft-0a1b2c3d", "how-to"), true); await B.savePost({ ...p, slug: "how-to", publish_at: new Date(Date.now() - 9000).toISOString() }, false);
    const w = await B.saveWork({ ...p, slug: "how-to", body: "new words" }, "u1", ""); assert.ok(w); assert.equal(await B.saveWork({ ...p, slug: "how-to" }, "u2", ""), null); await wait(); assert.ok(await B.saveWork({ ...p, slug: "how-to", body: "newer" }, "u1", w!));
    assert.equal((await B.livePost("how-to"))!.body, p.body); const k = await B.draftKey("how-to"); assert.equal((await B.draftPost("how-to", k))!.body, "newer"); assert.equal(await B.draftPost("how-to", "guess"), null);
    await B.dropWork("how-to"); assert.equal(await B.saveWork({ ...p, slug: "how-to" }, "u1", w!), null); // put out meanwhile: the old window can't bring it back
    await B.keepVersion({ ...p, slug: "how-to", body: "one" }, "u1"); await B.keepVersion({ ...p, slug: "how-to", body: "two" }, "u1"); await B.keepVersion({ ...p, slug: "how-to", body: "three" }, "u1", true); assert.deepEqual((await B.versionsOf("how-to")).map((v) => v.body), ["three", "one"]);
    db.exec("DROP TABLE post_stats; DROP TABLE post_claps"); await B.countOne("how-to", "views"); await B.countOne("how-to", "views"); assert.equal(await B.clap("how-to", "a", 3), 3); assert.equal(await B.clap("how-to", "a", 2), 3); assert.equal(await B.clap("how-to", "b", 999), 53);
    assert.deepEqual({ ...(await B.countsOf("how-to")) }, { views: 2, reads: 0, shares: 0, claps: 53 }); assert.equal((await B.allCounts()).length, 2); assert.equal(await B.isOut("how-to"), true); assert.equal(await B.isOut("draft-0a1b2c3d"), false);
    // read aloud: an article is due until it's recorded, and again once it changes
    assert.deepEqual((await B.unread()).map((x) => x.slug).sort(), ["how-to", "older"]); const v = { path: "r2/voice/a.mp3", secs: 9, hash: "h", at: (await B.onePost("how-to"))!.updated_at }; await B.saveVoice("how-to", v); assert.deepEqual((await B.unread()).map((x) => x.slug), ["older"]); assert.equal((await B.voiceOf("how-to"))!.secs, 9);
    await wait(); await B.savePost({ ...p, slug: "how-to", body: "changed" }, false); assert.equal((await B.unread()).find((x) => x.slug === "how-to")!.was, "h");
  } finally { globalThis.fetch = real; }
});
