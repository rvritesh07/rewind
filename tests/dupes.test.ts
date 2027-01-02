// Same question paper or not (lib/dupes): copies with different numbering, spacing or a few typos are the same;
// a different paper, a different year or set is not merged on its own. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { lsh, overlap, pieces, signature, verdict, type Side } from "../lib/dupes";

const paper = Array.from({ length: 30 }, (_, i) => `Explain the working principle of component number ${["alpha", "beta", "gamma", "delta", "epsilon"][i % 5]} in the given ${["circuit", "program", "system"][i % 3]} with a neat diagram and suitable example for case ${String.fromCharCode(97 + (i % 26))}${i}`).join(". ");
const retyped = paper.replace(/\. /g, "\nQ. ").replace(/neat/g, "neat,").replace(/Explain/g, "EXPLAIN");
const other = Array.from({ length: 30 }, (_, i) => `Write a short note on the history of the ${["mughal", "maratha", "british"][i % 3]} period and its effect on trade route ${i}`).join(". ");
const side = (id: string, o: Partial<Side> = {}): Side => ({ id, body_id: "u1", year: 2019, variant: "Main exam", language: "English", pieces: 200, ...o });

test("the same paper typed differently is the same; a different paper isn't", () => {
  const a = pieces(paper), b = pieces(retyped), c = pieces(other);
  assert.ok(overlap(a, b) > 0.9, String(overlap(a, b)));
  assert.ok(overlap(a, c) < 0.1);
});
test("likely pairs are found among many papers", () => {
  const items = [["a", paper], ["b", retyped], ["c", other]].map(([id, t]) => ({ id, sig: signature(pieces(t)) }));
  const pairs = lsh(items).map((p) => p.join("|"));
  assert.ok(pairs.includes("a|b")); assert.ok(!pairs.includes("a|c"));
});
test("only the same exam merges on its own; other years and sets go to an admin", () => {
  assert.equal(verdict(side("a"), side("b"), 0.95), "same");
  assert.equal(verdict(side("a"), side("b", { year: 2020 }), 0.95), "check");
  assert.equal(verdict(side("a"), side("b", { variant: "Set B" }), 0.95), "check");
  assert.equal(verdict(side("a", { subject_id: "s" }), side("b", { subject_id: "s" }), 0.8), "check");
  assert.equal(verdict(side("a", { subject_id: "s" }), side("b", { subject_id: "t" }), 0.8), null); // another subject, the same instructions
  assert.equal(verdict(side("a", { variant: "Main exam · Set 30/1/1" }), side("b", { variant: "Main exam · Set 30/1/2" }), 0.97), null); // two sets
  assert.equal(verdict(side("a"), side("b", { year: 2020 }), 0.8), null);
  assert.equal(verdict(side("a"), side("b"), 0.5), null);
  assert.equal(verdict(side("a"), side("b", { language: "Hindi" }), 0.99), null);
  assert.equal(verdict(side("a", { pieces: 10 }), side("b"), 0.99), null);
});
