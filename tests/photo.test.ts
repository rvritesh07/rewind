// Straightening phone photos: when to trust the page scanic found. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { keepAsIs } from "../lib/readPaper";

test("a page that is a sensible part of the photo gets straightened", () => {
  assert.equal(keepAsIs(0.47 * 1e6, 1e6), false);
  assert.equal(keepAsIs(0.85 * 1e6, 1e6), false);
});
test("a tiny 'page' or one that already fills the photo is left alone", () => {
  assert.equal(keepAsIs(0.1 * 1e6, 1e6), true);
  assert.equal(keepAsIs(0.97 * 1e6, 1e6), true);
});
