// The paper's year: the exam's own date wins over a folder year in the address. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { pickYear } from "../lib/crawler/classify";

const link = (url: string, heading = "", link_text = "") => ({ url, heading, link_text, row_text: "" }) as never;
test("exam date beats the upload folder", () => {
  assert.equal(pickYear(link("https://sndt.ac.in/pdf/cde/old-question-papers/2023/bcom-exam-oct-22.zip", "B.Com. I (Distance Education) Exam October-2022"), "", 1990, 2026), 2022);
  assert.equal(pickYear(link("https://sndt.ac.in/pdf/x/2024/ma.zip", "Old Question Papers M.A. I"), "MA Sem-II Exam SeptOct-2022/MA_203502.PDF", 1990, 2026), 2022);
});
test("plain folder years still work", () => {
  assert.equal(pickYear(link("https://gate2026.iitg.ac.in/doc/download/2019/ec_2019.pdf", "QUESTION PAPERS OF 2019"), "", 1990, 2026), 2019);
  assert.equal(pickYear(link("https://x.in/papers/physics.pdf", "Question papers 2021"), "", 1990, 2026), 2021);
});
test("a folder trail counts its deepest exam date", () => {
  assert.equal(pickYear(link("https://bknmu.edu.in/BulkUpload/OLDQuestionPaper/2022%20-%20MARCH-APRIL-2022%20EXAM/P.G/Tax.pdf", "2021 - OCT-NOV-2021 EXAM > 2022 - MARCH-APRIL-2022 EXAM > P.G"), "", 1990, 2026), 2022);
  assert.equal(pickYear(link("https://x.in/a/b.pdf", "2021 - OCT-NOV-2021 EXAM > 2022 - MARCH-APRIL-2022 EXAM"), "", 1990, 2026), 2022);
});
test("a file inside a ZIP names its own year", () => {
  assert.equal(pickYear(link("https://sndt.ac.in/pdf/cdoe/old-question-papers/2024/certificate-course.zip", "Previous year Question Papers"), "Guidnance and Counseling Question paper 2022.pdf", 1990, 2026), 2022);
});
