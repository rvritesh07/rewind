// Search suggestions forgive one typo per word. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { spellings } from "../components/SearchSuggest";

const vocab = ["physics", "chemistry", "accountancy", "mathematics", "hindi", "history", "botany", "jac", "class", "12"];
test("one slip finds the real word", () => {
  assert.ok(spellings(vocab, "phisics").includes("physics"));
  assert.ok(spellings(vocab, "chemsitry").includes("chemistry"));
  assert.ok(spellings(vocab, "acountancy").includes("accountancy"));
});
test("short words and numbers are not guessed", () => {
  assert.deepEqual(spellings(vocab, "jak"), []);
  assert.deepEqual(spellings(vocab, "2024"), []);
});
