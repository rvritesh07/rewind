// Request answers: the team pastes a paper's link or id. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { paperIdOf } from "../lib/paperLink";

test("a paper link or id gives the id; anything else gives null", () => {
  const id = "3f2a9c1e-7b4d-4e8a-9c2f-1a2b3c4d5e6f";
  assert.equal(paperIdOf(`https://rewindpyq.com/paper/${id}`), id);
  assert.equal(paperIdOf(`/paper/${id}?from=search#top`), id);
  assert.equal(paperIdOf(`  ${id} `), id);
  assert.equal(paperIdOf("https://rewindpyq.com/papers?q=physics"), null);
  assert.equal(paperIdOf("physics 2024 paper"), null);
});
