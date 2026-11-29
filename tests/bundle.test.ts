// Combined PDFs: the first page of a paper scores as a start, a continued page does not. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { startScore } from "../lib/crawler/bundle.core";

test("a header with 'Time : Three hours' and 'Maximum : 75 marks' starts a paper", () => {
  const first = "D–1789\nDISTANCE EDUCATION\nCOMMON FOR B.A./B.Sc./B.C.A. DEGREE EXAMINATION,\nDECEMBER 2023.\nFirst Semester\nPart I — COMMUNICATION SKILLS – I\n(CBCS 2018 – 2019 Academic Year Onwards)\nTime : Three hours\nMaximum : 75 marks\nSECTION A — (10 × 2 = 20 marks)\nAnswer ALL questions.";
  const next = "D–1789\n2\nSECTION B — (5 × 5 = 25 marks)\nAnswer ALL questions, Choosing either (a) or (b).\n11. (a)\nDiscuss the different types of Communication.";
  assert.ok(startScore(first) >= 5);
  assert.ok(startScore(next) < 5);
});
