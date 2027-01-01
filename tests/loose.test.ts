// Questions the rules reader can't tell apart (lib/rebuild/loose): how universities really print them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { looseQuestions } from "../lib/rebuild/loose";
import { mdLines } from "../lib/rebuild/markdown";
import { units } from "../lib/repeats";

const read = (md: string) => units({ v: 1, instructions: [], untyped: true, sections: looseQuestions(mdLines(md).lines) }, 0).map((u) => u.text);

test("questions printed Q.1(a), or run together by the PDF, are told apart", () => {
  assert.deepEqual(read("2. Attempt all questions.\n5. Tables to be supplied in the examination hall.\nQ.1(a) Distinguish between accuracy and precision in measurements. [2] 1 2\nQ.1(b) What is a probability density function? [5] 1 2\nQ.2(a) Define a signal with an example. CO2 BL2"),
    ["Distinguish between accuracy and precision in measurements.", "What is a probability density function?", "Define a signal with an example."]);
  assert.deepEqual(read("1. Trace India’s foreign policy since 1947.2. Discuss the role of institutions in foreign policy. 203. Examine the policy towards major powers."),
    ["Trace India’s foreign policy since 1947.", "Discuss the role of institutions in foreign policy.", "Examine the policy towards major powers."]);
  assert.deepEqual(read("Que.1 Evaluate Ted Hughes as a poet.OR(14)Que.1 Evaluate Philip Larkin as a poet.Que.2 Write a note on dramatic techniques."),
    ["Evaluate Ted Hughes as a poet.", "Evaluate Philip Larkin as a poet.", "Write a note on dramatic techniques."]);
  // the Hindi copy in an old font's codes is cut; a number inside a sentence doesn't start a question
  assert.deepEqual(read("Q.1. Explain the intensity of poverty in India since 1991. It has 4. Say why.xjhch dh vo/kkj.kk dks ifjHkkf\"kr dhft,A\nQ.2. Write a note on agricultural marketing."),
    ["Explain the intensity of poverty in India since 1991. It has 4. Say why.", "Write a note on agricultural marketing."]);
});
