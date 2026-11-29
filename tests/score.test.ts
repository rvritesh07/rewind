// Retyped papers: a reading that found no marks, or far fewer than the paper's maximum, never publishes on its own. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreContent } from "../lib/rebuild/parse";
import type { PaperContent } from "../lib/rebuild/types";

const paper = (marks: number[], maxMarks = 80): PaperContent => ({ v: 1, instructions: [], maxMarks, time: "3 Hours",
  sections: [{ questions: marks.map((m, i) => ({ n: String(i + 1), text: "Question", ...(m ? { marks: m } : {}) })) }] });

test("instructions read as questions (no marks at all) stay below the publish line", () => {
  assert.ok(scoreContent(paper([0, 0, 0, 0, 0, 0])).score < 70);
});
test("far fewer marks than the maximum stays below the publish line", () => {
  assert.ok(scoreContent(paper([25, 10, 0, 0, 0])).score < 70);
});
test("a complete paper still publishes", () => {
  assert.ok(scoreContent(paper([20, 20, 20, 20, 0])).score >= 70);
});
