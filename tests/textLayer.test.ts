// A PDF's own text (lib/rebuild/textLayer): real words are used, an old Hindi font's codes and empty scans aren't. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanQuestion, judgeTextLayer, readable, textQuestions } from "../lib/rebuild/textLayer";

const paper = ["# x.pdf", "## Contents", "### Page 1", "B.A. (Hons) Political Science Semester II Examination 2022", "Time: 3 Hours Maximum Marks: 75",
  "Attempt any five questions. All questions carry equal marks.",
  ...Array.from({ length: 8 }, (_, i) => `${i + 1}. Discuss the role of the Election Commission in a democracy and explain how it ensures free and fair elections in India. (15)`)].join("\n");

test("typed text is used; a legacy font's codes and an empty scan are not", () => {
  assert.ok(judgeTextLayer(paper).use);
  assert.equal(judgeTextLayer(paper).c?.reader, "cloudflare");
  assert.equal(readable("~~f.:1-mftl~tR 3rq;rr 3fjwl-1icf) Rl~Q 1 ~USM~~ ~SM 3f~qtif~¥I {IG1\"1 lR'i II 2fi s:4 fl a '(la): M-M c~ ".repeat(8)), false);
  assert.equal(judgeTextLayer("### Page 1\n\n### Page 2\n").use, null);
});

test("only clean questions are listed", () => {
  assert.ok(cleanQuestion("1", "Describe the physiology of Circulation in Insect?"));
  assert.ok(cleanQuestion("2", "Discuss the causes which lead to interpersonal barriers in communication."));
  assert.equal(cleanQuestion("4", "En€.g ahil.bl€ in auels i! sloEd as :"), false);
  assert.equal(cleanQuestion("10", "30 बजे िक परी ा ी के वि न-प को प गे और इस अव ि के दौरान"), false);
  assert.equal(cleanQuestion("10", "15 a.m. to 10.30 a.m., the candidates will read the question paper only"), false);
  assert.equal(cleanQuestion("1", "386 350 370 Assume that the vapor phase behaves ideally"), false);
  assert.equal(cleanQuestion("0", "5 mm. The circular scale has 100 divisions and for one full rotation"), false);
});

test("a read paper's page lists its clean questions, without scan noise or another site's line", () => {
  const q = ["{0}------------------------------------------------", "1. Define Tons of Refrigeration and explain it. 1 1", "2. Differentiate between the VCRS and VARS systems. ::::28/02/2025::::E",
    "3. Draw the P-h and T-S diagram for a VCRS system.", "4. Explain the heat pump. Downloaded from www.somepapers.com for free", "5. N€ff.g ahil.bl€ in auels i! sloEd as the other"].join("\n");
  assert.deepEqual(textQuestions(q).map((x) => x.text), ["Define Tons of Refrigeration and explain it.", "Differentiate between the VCRS and VARS systems.", "Draw the P-h and T-S diagram for a VCRS system."]);
  assert.deepEqual(textQuestions("1. Define Tons of Refrigeration and explain it."), []);
  assert.deepEqual(textQuestions(""), []);
});
