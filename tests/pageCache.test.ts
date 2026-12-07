// Edge page cache (lib/pageCache, used by workers/site): only anonymous page views, kept apart by deploy, language and look. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { pageKey } from "../lib/pageCache";

const env = { CF_VERSION: { id: "v1" } };
const req = (path: string, headers: Record<string, string> = {}, method = "GET") => new Request(`https://rewindpyq.com${path}`, { method, headers });

test("anonymous pages get a key per deploy, language and look", () => {
  assert.equal(pageKey(req("/papers?q=physics"), env)?.url, "https://rewindpyq.com/papers?q=physics&__v=v1.en.");
  assert.equal(pageKey(req("/", { cookie: "lang=hi; look=night" }), env)?.url, "https://rewindpyq.com/?__v=v1.hi.night");
});

test("signed-in, private, client-navigation and non-GET requests are never cached", () => {
  for (const r of [req("/", { cookie: "rw_me=%7B%7D" }), req("/account"), req("/api/status"), req("/admin"), req("/saved"), req("/", { rsc: "1" }), req("/?_rsc=x"), req("/", { authorization: "Bearer x" }), req("/", {}, "POST")])
    assert.equal(pageKey(r, env), null, r.url);
});
