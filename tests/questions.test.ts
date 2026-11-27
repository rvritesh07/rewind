// Question index pieces: flattening a typed-out paper, finding repeated questions, packing vectors. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { DIM, flatten, packVectors, repeats, unpackVectors } from "../lib/questions";
import type { PaperContent } from "../lib/rebuild/types";

test("flatten keeps real questions with their anchors", () => {
  const c: PaperContent = { v: 1, instructions: [], sections: [
    { questions: [{ n: "1", text: "Answer any five questions." }, { n: "2", text: "Explain the KDD process", parts: [{ n: "a", text: "with a diagram" }], marks: 5 }] },
    { questions: [{ n: "1", text: "Define data warehouse and its uses." }] }] };
  assert.deepEqual(flatten(c).map((q) => [q.anchor, q.text, q.marks]), [["0-1", "Explain the KDD process (a) with a diagram", 5], ["1-0", "Define data warehouse and its uses.", null]]);
});

const unit = (k: number, near = 0) => { const v = new Float32Array(DIM); v[k] = Math.sqrt(1 - near * near); v[(k + 1) % DIM] = near; return v; };
const join = (vs: Float32Array[]) => { const o = new Float32Array(vs.length * DIM); vs.forEach((v, i) => o.set(v, i * DIM)); return o; };

test("repeats need two different papers", () => {
  // 0 and 2 are the same question in papers 0 and 1; 1 and 3 are the same question twice in paper 0
  const vec = join([unit(0), unit(5), unit(0, 0.1), unit(5, 0.05)]);
  assert.deepEqual(repeats(vec, [0, 0, 1, 0]), [[0, 2]]);
});

test("vectors survive packing", () => {
  const v = join([unit(3, 0.3)]); const back = unpackVectors(packVectors(v));
  assert.ok(Math.abs(back[3] - v[3]) < 0.01 && Math.abs(back[4] - v[4]) < 0.01);
});
