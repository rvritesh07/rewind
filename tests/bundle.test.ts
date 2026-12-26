// Combined PDFs: the first page of a paper scores as a start, a continued page does not. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { rtuHead, startScore } from "../lib/crawler/bundle.core";

test("a header with 'Time : Three hours' and 'Maximum : 75 marks' starts a paper", () => {
  const first = "D–1789\nDISTANCE EDUCATION\nCOMMON FOR B.A./B.Sc./B.C.A. DEGREE EXAMINATION,\nDECEMBER 2023.\nFirst Semester\nPart I — COMMUNICATION SKILLS – I\n(CBCS 2018 – 2019 Academic Year Onwards)\nTime : Three hours\nMaximum : 75 marks\nSECTION A — (10 × 2 = 20 marks)\nAnswer ALL questions.";
  const next = "D–1789\n2\nSECTION B — (5 × 5 = 25 marks)\nAnswer ALL questions, Choosing either (a) or (b).\n11. (a)\nDiscuss the different types of Communication.";
  assert.ok(startScore(first) >= 5);
  assert.ok(startScore(next) < 5);
});

test("an RTU header is read without AI: title, code, exam code and year", () => {
  const h = (t: string) => rtuHead(t) as Exclude<ReturnType<typeof rtuHead>, false | null>;
  const mba = h("Roll No. Total No of Pages: |2\n= 3M3336\n(a2) M. B. A. III - Sem. (Main / Back) Exam., Feb.-March - 2021\nMarketing\nM - 321 Retail Management\n(Major - II)\nTime: 2 Hours [To be converted as per scheme]");
  assert.deepEqual([mba.subject, mba.paper_code, mba.exam_code, mba.year], ["Retail Management", "M-321", "3M3336", 2021]);
  const be = h("Roll No. Total No. of Pages: [4]\n1E3101\n“4 B. Tech. I - Sem. (Main / Back) Exam., - 2025\nS| 1F Y2-01 Engineering Mathematics - I\nTime: 3 Hours Maximum Marks: 70");
  assert.deepEqual([be.subject, be.exam_code, be.year], ["Engineering Mathematics I", "1E3101", 2025]);
  assert.equal(h("B.Tech. I1I-Sem (Main & Back) 2025-26\nArtificial Intelligence\n3CS2-01 Advanced Engineering Mathematics\nAID,CALCS,IT\n3E1201\nTime : 3 Hours").year, 2026);
  const old = h("Total Printed Pages : 4\nB.Tech. (Sem. III) (Reback) Examination, January - 2013\nData Structures & Algorithms\n(Common for Comp. Engg., IT & EX)\nTime : 3 Hours");
  assert.deepEqual([old.subject, old.paper_code], ["Data Structures & Algorithms", ""]);
  assert.equal(rtuHead("Q.9 Why is coordination considered the essence of management?\nPART - B\nAttempt any five questions"), false);
  assert.equal(rtuHead("Roll No. Total No. of Pages: 2\nM.B.A. III - Sem. Exam 2022\nTime: 3 Hours"), null); // no title: the AI is asked
});
