// A paper read from its pages comes back as one question a line; a broken line costs that question only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readLine } from "../lib/revi/readPaper";

test("a line becomes a question, with its symbols untouched", () => {
  const q = readLine('{"n":"6","section":"SECTION A","text":"If HCF(98, 28) = m and LCM(98, 28) = n, then the value of n − 7m is :","marks":1,"options":["0","28","98","198"]}', 5)!;
  assert.equal(q.key, "t5"); assert.match(q.text, /n − 7m/); assert.deepEqual(q.options, ["0", "28", "98", "198"]); assert.equal(q.section, "SECTION A"); assert.equal(q.figure, undefined);
});
test("fences, half lines and questions with no words are left out", () => {
  for (const l of ["```json", "```", '{"n":"7","text":"Find the va', '{"n":"8","text":""}', "", "No questions found.", '{"none":true}']) assert.equal(readLine(l, 0), null, l);
});
test("a diagram is marked; one lonely option isn't a choice", () => {
  const q = readLine('{"n":"10","text":"The graph shows…","figure":true,"options":["3"]},', 0)!; assert.equal(q.figure, true); assert.equal(q.options, undefined);
});
