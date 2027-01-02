// Edge page cache (lib/pageCache, used by workers/site): only anonymous page views, kept apart by deploy, language and look. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { pageKey, pageTtl } from "../lib/pageCache";
import { strayHit } from "../lib/strayHits";

const env = { CF_VERSION: { id: "v1" } };
const req = (path: string, headers: Record<string, string> = {}, method = "GET") => new Request(`https://rewindpyq.com${path}`, { method, headers });

test("anonymous pages get a key per deploy, language and look", () => {
  assert.equal(pageKey(req("/papers?q=physics"), env)?.url, "https://rewindpyq.com/papers?q=physics&__v=v1.en.");
  assert.equal(pageKey(req("/paper/x?utm_source=chatgpt.com"), env)?.url, pageKey(req("/paper/x"), env)?.url);
  assert.equal(pageKey(req("/", { cookie: "lang=hi; look=night" }), env)?.url, "https://rewindpyq.com/?__v=v1.hi.night");
});

test("signed-in, private, client-navigation and non-GET requests are never cached", () => {
  for (const r of [req("/", { cookie: "rw_me=%7B%7D" }), req("/account"), req("/api/status"), req("/admin"), req("/saved"), req("/", { rsc: "1" }), req("/?_rsc=x"), req("/", { authorization: "Bearer x" }), req("/", {}, "POST")])
    assert.equal(pageKey(r, env), null, r.url);
});

test("a blocked robot never gets a kept page; search engines and ChatGPT do", () => {
  for (const ua of ["CCBot/2.0", "Mozilla/5.0 (compatible; Bytespider)"]) assert.equal(pageKey(req("/", { "user-agent": ua }), env), null, ua);
  for (const ua of ["Mozilla/5.0 (compatible; Googlebot/2.1)", "Mozilla/5.0 (compatible; OAI-SearchBot/1.3)", "Mozilla/5.0 (Linux; Android 14) Chrome/150 Mobile Safari/537.36"]) assert.ok(pageKey(req("/", { "user-agent": ua }), env), ua);
});

test("papers and lists are kept 30 minutes; searches, not-found pages and the rest 2", () => {
  for (const p of ["/", "/paper/x", "/pyq/jac/class-10", "/papers"]) assert.equal(pageTtl(p, "<html>"), 1800, p);
  for (const p of ["/leaderboard", "/blog/x", "/request", "/paperwork"]) assert.equal(pageTtl(p, "<html>"), 120, p);
  assert.equal(pageTtl("/papers", '<meta name="robots" content="noindex, follow">'), 120);
  assert.equal(pageTtl("/paper/x", "NEXT_HTTP_ERROR_FALLBACK;404"), 120);
});

const ID = "5b05d0d9-edfc-419e-ac60-98ab50fb88c8";
test("old removal and download links are answered without building a page", async () => {
  const moved = strayHit(req(`/removal?paper=${ID}`))!; assert.equal(moved.status, 301); assert.equal(moved.headers.get("location"), `https://rewindpyq.com/removal#paper=${ID}`);
  assert.equal(strayHit(req("/removal?paper=%22%3E<script>"))!.headers.get("location"), "https://rewindpyq.com/removal");
  assert.match(await strayHit(req(`/api/download/${ID}`))!.text(), new RegExp(`/paper/${ID}\\?gate=dl`));
  assert.equal(strayHit(req("/_next/static/css/old.css"))!.status, 404);
  for (const [from, to] of [["/**", "/"], ["/%2A%2A", "/"], ["/pyq/skmu**", "/pyq/skmu"], ["/pyq/skmu).", "/pyq/skmu"], ["/papers**?q=bca", "/papers?q=bca"]]) assert.equal(strayHit(req(from))!.headers.get("location"), `https://rewindpyq.com${to}`, from);
  for (const p of ["/", "/papers?q=c**", "/pyq/skmu/b-a"]) assert.equal(strayHit(req(p)), null, p);
  for (const r of [req("/removal"), req(`/api/download/${ID}?t=1.x`), req(`/api/download/${ID}?count=1`), req(`/api/download/${ID}`, { cookie: "a=1; rw_hv=1" }), req(`/paper/${ID}`), req("/api/download/x")]) assert.equal(strayHit(r), null, r.url);
});
