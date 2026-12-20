import { test } from "node:test";
import assert from "node:assert/strict";
import { groupWeek, weekLines } from "../lib/digest";
import { weeklyPapers } from "../lib/emailTemplates";
import { renderEmail, renderText } from "../lib/emailTemplates";

// What every student receives once a week. The count in the subject line has to be the real total, not the part we
// list, and a student must never appear in someone else's email.

const row = (user_id: string, program: string, n: number) => ({ user_id, program, body: "SKMU", n });

test("each student gets only their own courses, busiest first", () => {
  const g = groupWeek([row("a", "BCA", 2), row("b", "BA", 9), row("a", "BSc", 7)]);
  assert.deepEqual([...g.keys()], ["a", "b"]);
  assert.deepEqual(g.get("a")!.map((r) => r.program), ["BSc", "BCA"]);
  assert.equal(g.get("b")!.length, 1);
});

test("the total counts every course, even the ones the email doesn't list", () => {
  const list = Array.from({ length: 9 }, (_, i) => row("a", `Course ${i}`, i + 1));
  const { total, rows } = weekLines(groupWeek(list).get("a")!);
  assert.equal(total, 45);     // 1+2+…+9: nothing dropped from the count
  assert.equal(rows.length, 6); // but only six lines to read
  assert.equal(rows[0][1], "9"); // busiest first
});

test("one new paper reads as one, not '1 new papers'", () => {
  const e = weeklyPapers({ name: "Ritesh", total: 1, rows: [["BCA · SKMU", "1"]], top: "BCA · SKMU" });
  assert.equal(e.subject, "1 new paper for you this week");
  assert.match(e.title[0], /^One new paper,$/);
});

test("the email is an update, so unsubscribing stops it", () => {
  const e = weeklyPapers({ total: 4, rows: [["BCA · SKMU", "4"]], top: null });
  assert.equal(e.kind, "update"); // "essential" would keep mailing people who opted out
  assert.match(e.subject, /^4 new papers/);
});

test("it renders to HTML and plain text without losing the courses", () => {
  const e = weeklyPapers({ name: "Ritesh", total: 5, rows: [["BCA · SKMU", "3"], ["BA · RU", "2"]], top: "BCA · SKMU" });
  const html = renderEmail(e), text = renderText(e);
  for (const s of ["BCA · SKMU", "BA · RU"]) { assert.ok(html.includes(s), `html missing ${s}`); assert.ok(text.includes(s), `text missing ${s}`); }
  assert.ok(!html.includes("undefined"));
});
