// The paper page's repeated questions (lib/repeatPick). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { pickRepeats } from "../lib/repeatPick";
import type { Shard } from "../lib/questions";

const shard = (years: number[], rep: number[][]): Shard => ({
  v: 1, subject: "s", built: "", e: "", rep,
  papers: years.map((y, k) => [`p${k}`, y, "Main exam"]),
  q: years.flatMap((_, k) => [[k, `0-${k}`, "1", `question ${k}a`, null], [k, `1-${k}`, "2", `question ${k}b`, null]] as Shard["q"]),
});

test("three or more years: repeats listed, this paper's first, in its own wording", () => {
  const r = pickRepeats(shard([2022, 2023, 2024], [[0, 2], [1, 3, 5]]), "p2");
  assert.equal(r.kind, "list");
  assert.deepEqual(r.items.map((x) => x.i), [5, 2]); // p2's group first, in p2's words; the other in its newest (2023) words
  assert.deepEqual(r.items[0].years, [2022, 2023, 2024]);
});

test("two years back to back are shown as a pair; two far apart, or one, say there's too little", () => {
  assert.equal(pickRepeats(shard([2025, 2026], [[0, 2]]), "p0").kind, "pair");
  assert.equal(pickRepeats(shard([2019, 2026], [[0, 2]]), "p0").kind, "few");
  assert.equal(pickRepeats(shard([2026], []), "p0").kind, "few");
  assert.equal(pickRepeats(null, "p0").kind, "few");
});
