// Rewind's blog: what may be saved, when an article shows, and that its text can't carry anything but text and links.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPost, isLive, postImage, type Post } from "../lib/blogPost";

const good = { title: "How to revise in a week", description: "A plan for the last seven days before an exam, hour by hour.", body: "word ".repeat(320), image: "/blog/six-weeks-to-boards.jpg", alt: "", author: "Asha Rao", topic: "Study skills", status: "on", publish_at: "2027-01-05T18:30:00+05:30" };

test("an article is checked before it can go live; a draft may be unfinished; its address never changes", () => {
  const p = cleanPost(good) as Post; assert.equal(p.slug, "how-to-revise-in-a-week"); assert.equal(p.publish_at, "2027-01-05T13:00:00.000Z");
  assert.equal((cleanPost({ ...good, title: "A new title for it" }, p) as Post).slug, p.slug);
  for (const [x, why] of [[{ body: "short" }, /300 words/], [{ image: "" }, /picture/], [{ image: "https://evil.example/x.jpg" }, /can't be used/], [{ image: "r2/papers/secret.pdf" }, /can't be used/], [{ topic: "Other" }, /topic/], [{ author: " " }, /who wrote/], [{ publish_at: "soon" }, /day/], [{ title: "परीक्षा की तैयारी" }, /address/]] as const) assert.match(cleanPost({ ...good, ...x }) as string, why);
  assert.equal((cleanPost({ ...good, body: "", image: "", status: "draft" }) as Post).status, "draft");
  assert.equal(postImage("r2/notify/3f1c2a9e-1b2c-4d5e-8f90-a1b2c3d4e5f6.jpg"), "/api/push/image?p=r2%2Fnotify%2F3f1c2a9e-1b2c-4d5e-8f90-a1b2c3d4e5f6.jpg");
});

test("students see an article only once its time has come, and never a draft or a deleted one", async () => {
  const { DatabaseSync } = await import("node:sqlite" as string); const db = new DatabaseSync(":memory:"); const real = globalThis.fetch; process.env.DATA_SYNC_KEY = "k";
  globalThis.fetch = (async (_u: string, o: { body: string }) => new Response(JSON.stringify({ results: (JSON.parse(o.body).stmts as { sql: string; params?: unknown[] }[]).map((s) => db.prepare(s.sql).all(...(s.params || []))) }))) as typeof fetch;
  try {
    const { allPosts, livePost, livePosts, savePost } = await import("../lib/blog"); await allPosts(); db.exec("CREATE TABLE users (id TEXT, avatar_url TEXT); INSERT INTO users VALUES ('u1', 'https://lh3.googleusercontent.com/a')");
    const at = (h: number) => new Date(Date.now() + h * 3600_000).toISOString(); const p = cleanPost(good) as Post;
    for (const [slug, x] of Object.entries({ "is-live": { publish_at: at(-1) }, "is-next": { publish_at: at(1) }, "is-draft": { publish_at: at(-1), status: "draft" }, "is-gone": { publish_at: at(-1), status: "gone" } })) assert.equal(await savePost({ ...p, slug, author_id: "u1", ...x } as Post, true), true);
    assert.deepEqual((await livePosts()).map((x) => x.slug), ["is-live"]); const a = (await livePost("is-live"))!; assert.equal(`${a.author} ${a.photo}`, "Asha Rao https://lh3.googleusercontent.com/a");
    for (const s of ["is-next", "is-draft", "is-gone", "../x"]) assert.equal(await livePost(s), null);
    assert.equal(await savePost({ ...p, slug: "is-live", title: "Something else" }, true), false); assert.equal((await livePost("is-live"))!.title, p.title);
    await savePost({ ...p, slug: "is-next", publish_at: at(-0.1) }, false); assert.equal((await livePosts())[0].slug, "is-next"); assert.ok((await livePost("is-next"))!.photo); // someone else's edit keeps the author
    assert.deepEqual((await allPosts()).map((x) => isLive(x)).sort(), [false, false, true, true]);
  } finally { globalThis.fetch = real; }
});

test("an article's text becomes headings, tables and safe links, never markup of its own", async () => {
  (globalThis as { React?: unknown }).React = await import("react"); // tsx compiles JSX the older way
  const { default: Article } = await import("../components/blog/Article"); type El = { type: unknown; props: Record<string, unknown> };
  const out = (n: unknown): string => Array.isArray(n) ? n.map(out).join("") : n == null || typeof n === "boolean" ? "" : typeof n !== "object" ? String(n).replace(/</g, "&lt;")
    : ((e: El): string => typeof e.type === "function" ? out((e.type as (p: object) => unknown)(e.props)) : typeof e.type !== "string" ? out(e.props.children) : `<${e.type}${Object.entries(e.props).filter(([k]) => k !== "children").map(([k, v]) => (v === undefined ? "" : ` ${k}="${v}"`)).join("")}>${out(e.props.children)}</${e.type}>`)(n as El);
  const html = out(Article({ text: "## The *big* plan\n\nSee [NTA](https://nta.ac.in/x), [ours](/papers), [bad](javascript:alert(1)) and **bold [in](https://a.in)**.\n\n<script>x</script>\n\n| A | B |\n|---|---|\n| 1 | **2** |" }));
  assert.match(html, /<h2 id="the-big-plan">The <em>big<\/em> plan<\/h2>/); assert.match(html, /<a href="https:\/\/nta.ac.in\/x" target="_blank" rel="noopener noreferrer">NTA<\/a>/); assert.match(html, /<a href="\/papers">ours<\/a>/);
  assert.doesNotMatch(html, /href="javascript|<script/); assert.match(html, /<strong>bold <a href="https:\/\/a.in"/); assert.match(html, /<th scope="col">A<\/th>[\s\S]*<td><strong>2<\/strong><\/td>/);
});
