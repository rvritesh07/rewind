// Student's upload details against what the paper prints. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { close, crossCheck } from "../lib/review/crossCheck";

test("agreeing or silent papers pass", () => {
  assert.deepEqual(crossCheck({ body: "SKMU", year: 2025, course: "B.Sc", subject: "Data Science" }, { body: "SKMU", year: 2025, course: "Bachelor of Science", subject: "Introduction to Data Science" }), []);
  assert.deepEqual(crossCheck({ bodyId: "a", year: 2025, subject: "Maths" }, { bodyId: "a", year: null, subject: null }), []);
  assert.ok(close("BCA", "Bachelor of Computer Applications"));
});
test("a wrong year, university or subject is caught", () => {
  const c = crossCheck({ bodyId: "a", body: "SKMU", year: 2025, subject: "Data Science" }, { bodyId: "b", body: "Ranchi University", year: 2024, subject: "Organic Chemistry" });
  assert.deepEqual(c.map((x) => x.split(":")[0]), ["year", "university / board", "subject"]);
});
