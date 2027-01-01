// Which questions Revi works out slowly, which answers are never saved, and what a question with a diagram says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { needsWorking, secondThoughts, solveInput } from "../lib/revi/prompt";

test("numericals and proofs are worked out first; recall questions aren't", () => {
  for (const text of ["Find the area of a sector of angle 72°.", "Prove that √2 is irrational", "If 2x + 3y = 8, then a + b is", "Calculate the resistance", "x का मान ज्ञात कीजिए"]) assert.ok(needsWorking({ text }), text);
  for (const text of ["Discuss Ashoka's Dhamma.", "What is osmosis?", "Describe the town planning of the Indus Valley.", "Give me SKMU BA history 2023 paper", "मौलिक अधिकार कौन से हैं?"]) assert.ok(!needsWorking({ text }), text);
});
test("an answer that doubts itself is never kept for the next student", () => {
  assert.ok(secondThoughts("so $r = 20$). Wait, standard formula: $\\pi r^2$")); assert.ok(secondThoughts("= 14? Let me re-read the options.")); assert.ok(secondThoughts("a = b; wait, substituting"));
  assert.ok(!secondThoughts("The process asks the kernel to wait for any one of the descriptors.")); assert.ok(!secondThoughts("Let us consider a resistor in series."));
});
test("the model is told whether it can see the diagram", () => {
  const q = { n: "1", text: "Name the part X.", figure: true };
  assert.match(solveInput(q), /cannot see/); assert.match(solveInput(q, {}, true), /attached/);
});
