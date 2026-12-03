// A PDF's own text (lib/rebuild/textLayer): real words are used, an old Hindi font's codes and empty scans aren't. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { judgeTextLayer, readable } from "../lib/rebuild/textLayer";

const paper = ["# x.pdf", "## Contents", "### Page 1", "B.A. (Hons) Political Science Semester II Examination 2022", "Time: 3 Hours Maximum Marks: 75",
  "Attempt any five questions. All questions carry equal marks.",
  ...Array.from({ length: 8 }, (_, i) => `${i + 1}. Discuss the role of the Election Commission in a democracy and explain how it ensures free and fair elections in India. (15)`)].join("\n");

test("typed text is used; a legacy font's codes and an empty scan are not", () => {
  assert.ok(judgeTextLayer(paper).use);
  assert.equal(judgeTextLayer(paper).c?.reader, "cloudflare");
  assert.equal(readable("~~f.:1-mftl~tR 3rq;rr 3fjwl-1icf) Rl~Q 1 ~USM~~ ~SM 3f~qtif~¥I {IG1\"1 lR'i II 2fi s:4 fl a '(la): M-M c~ ".repeat(8)), false);
  assert.equal(judgeTextLayer("### Page 1\n\n### Page 2\n").use, null);
});
