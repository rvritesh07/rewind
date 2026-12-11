import { test } from "node:test";
import assert from "node:assert/strict";
import { pushSearch, readSearches, clearSearches, pushRecent, readRecent, removeRecent, readGone, clearRecent } from "../lib/recent";

// a tiny in-memory localStorage, the only browser piece lib/recent needs (read when called, so set up here is in time)
const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };

test("recent searches: newest first, no repeats, trimmed, at most six", () => {
  clearSearches();
  pushSearch("  cbse   physics "); pushSearch("x"); pushSearch("BCA dbms"); pushSearch("CBSE Physics");
  assert.deepEqual(readSearches(), ["CBSE Physics", "BCA dbms"]);
  for (let i = 0; i < 8; i++) pushSearch(`query ${i}`);
  assert.equal(readSearches().length, 6);
  assert.equal(readSearches()[0], "query 7");
  clearSearches(); assert.deepEqual(readSearches(), []);
});

test("a removed paper is remembered (to tell the account) until it is opened again or history is cleared", () => {
  clearRecent();
  pushRecent({ id: "a", title: "A", sub: "" }); pushRecent({ id: "b", title: "B", sub: "" });
  const at = readRecent().find((r) => r.id === "a")!.at;
  removeRecent("a");
  assert.deepEqual(readRecent().map((r) => r.id), ["b"]);
  assert.deepEqual(readGone(), [{ id: "a", at }]);
  pushRecent({ id: "a", title: "A", sub: "" });
  assert.deepEqual(readGone(), []);
  removeRecent("b"); clearRecent();
  assert.deepEqual([readRecent(), readGone()], [[], []]);
});
