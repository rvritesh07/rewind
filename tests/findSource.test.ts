// The source finder's page rules (lib/crawler/findSource). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { COLLEGE_EXCLUDE, csvField, nameKey, paperPages, paperPdfs, parseCsvLine, sameSite } from "../lib/crawler/findSource";

const home = "https://www.abcu.ac.in/";
test("finds the question-paper links on a home page, on the university's own site only", () => {
  const html = `<a href="/exam/previous-year-question-papers">Previous Year Question Papers</a> <a href="/notices">Notices</a>
    <a href="https://exam.abcu.ac.in/qp">Question Bank</a> <a href="https://other.com/question-papers">Question papers (other site)</a>
    <a href="/qp/2024.pdf">Question paper 2024</a>`;
  assert.deepEqual(paperPages(html, home, home), ["https://www.abcu.ac.in/exam/previous-year-question-papers", "https://exam.abcu.ac.in/qp"]);
});
test("counts paper PDFs, leaving out answer keys and syllabi", () => {
  const html = `<a href="a.pdf">Physics 2023</a><a href="b.pdf">Answer key</a><a href="syllabus-2024.pdf">BA</a><a href="a.pdf">again</a><a href="c.PDF?x=1">Chemistry</a>`;
  assert.equal(paperPdfs(html, "https://abcu.ac.in/qp/").length, 2);
});
test("a subdomain is the same university, a look-alike name is not", () => {
  assert.ok(sameSite("https://exam.abcu.ac.in/x", home));
  assert.ok(!sameSite("https://xabcu.ac.in/x", home));
});

test("college extras: CSV round trip, university names, internal tests left out", () => {
  const row = ['C-1', 'St. Xavier\'s College, "Autonomous"', "University of Mumbai", "xaviers.edu"];
  assert.deepEqual(parseCsvLine(row.map(csvField).join(",")), row);
  assert.equal(nameKey("The University of Mumbai (Id: U-0429)"), nameKey("University  of Mumbai"));
  const html = '<a href="/a.pdf">BA Sem 1 2023</a><a href="/b.pdf">Internal test 2023</a><a href="/c.pdf">Model question paper</a>';
  assert.equal(paperPdfs(html, "https://c.in/", COLLEGE_EXCLUDE).length, 1);
  assert.equal(paperPdfs(html, "https://c.in/").length, 3);
});
