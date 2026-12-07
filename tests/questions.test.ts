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

test("exam instructions and answer-key scraps are not questions; real questions are", async () => {
  const { isInstruction } = await import("../lib/questions");
  for (const t of ["Scribble pads will be provided for rough work for Part A. These have to be returned to the invigilator at the end of Part A exam.",
    "Part A carries a total of 150 marks. It contains 3 sections. All questions are mandatory.",
    "Each MCQ has four choices of which only one is the correct answer. In MCQs, the correct answer will be awarded 3 marks.",
    "Calculators, charts, graph-sheets, mobile phone and other electronic devices are NOT allowed.",
    "19 ( A ) Section 2BIOLOGY2.1 ( C", "सभी प्रश्न अनिवार्य हैं।"]) assert.ok(isInstruction(t), t);
  for (const t of ["Explain the KDD process with a diagram.", "Match the four starting materials (P, Q, R, S) given in List I with the reaction schemes in List II (A) P-1 (B) Q-2 (C) R-3 (D) S-4",
    "Let ABCD be a rectangle and a semicircle be drawn with AB as the diameter. (A) 4 (B) 6 (C) 8 (D) 10", "Present your final design concept with a neat sketch showing all the details."]) assert.ok(!isInstruction(t), t);
});

test("repeats count only across different years, and skip instructions", async () => {
  const { realRepeats } = await import("../lib/questions");
  const s = { v: 1 as const, subject: "s", built: "", e: "", papers: [["a", 2016, "Chennai"], ["b", 2016, "Rest of India"], ["c", 2020, "Main exam"]] as [string, number, string][],
    q: [[0, "0-0", "1", "Define entropy.", null], [1, "0-0", "1", "Define entropy.", null], [0, "0-1", "2", "Explain osmosis.", null], [2, "0-1", "2", "Explain osmosis.", null],
      [0, "0-2", "3", "Answers to the questions are to be marked on the OMR sheet provided.", null], [2, "0-2", "3", "Answers to the questions are to be marked on the OMR sheet provided.", null]] as [number, string, string, string, number | null][],
    rep: [[0, 1], [2, 3], [4, 5]] };
  assert.deepEqual(realRepeats(s), [[2, 3]]);
});
