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

test("one new paper never reads as '1 new papers', whichever day's wording is up", () => {
  for (let d = 0; d < 14; d++) {
    const at = new Date(Date.UTC(2026, 0, 1 + d));
    const e = weeklyPapers({ name: "Ritesh", total: 1, rows: [["BCA · SKMU", "1"]], top: "BCA · SKMU", at });
    assert.ok(!/1 (new )?papers\b/.test(`${e.subject} ${e.title.join(" ")} ${e.preheader}`), `plural on day ${d}: ${e.subject}`);
    assert.equal(e.hero?.caption, "new paper this week");
  }
});

test("the email is an update, so unsubscribing stops it", () => {
  const e = weeklyPapers({ total: 4, rows: [["BCA · SKMU", "4"]], top: null });
  assert.equal(e.kind, "update"); // "essential" would keep mailing people who opted out
  assert.equal(e.hero?.big, "4");
});

test("the wording changes day to day and comes back round", () => {
  const sub = (d: number) => weeklyPapers({ total: 9, rows: [], top: "BCA · SKMU", at: new Date(Date.UTC(2026, 0, 1 + d)) }).subject;
  const week = [0, 1, 2, 3, 4, 5].map(sub);
  assert.equal(new Set(week).size, 6);  // six days running, six different subject lines
  assert.equal(sub(6), week[0]);        // then the cycle repeats
});

test("it renders to HTML and plain text without losing the courses", () => {
  const e = weeklyPapers({ name: "Ritesh", total: 5, rows: [["BCA · SKMU", "3"], ["BA · RU", "2"]], top: "BCA · SKMU" });
  const html = renderEmail(e), text = renderText(e);
  for (const s of ["BCA · SKMU", "BA · RU"]) { assert.ok(html.includes(s), `html missing ${s}`); assert.ok(text.includes(s), `text missing ${s}`); }
  assert.ok(!html.includes("undefined"));
});

test("every notification line says what it is, not just a joke", () => {
  const { PUSH } = require("../lib/voice");
  for (const [i, f] of PUSH.entries()) {
    const m = f({ n: 4, program: "BCA", body: "SKMU" });
    assert.ok(m.title.length <= 34, `title ${i} too long for a phone: ${m.title}`);
    assert.ok(m.body.length <= 96, `body ${i} too long: ${m.body}`);
    assert.ok(m.body.includes("BCA · SKMU"), `line ${i} never says the course`);
    assert.ok(/\b4 papers\b/.test(m.body), `line ${i} never says how many`);
  }
  const one = PUSH.map((f: (p: { n: number; program: string; body: string }) => { body: string }) => f({ n: 1, program: "BCA", body: "SKMU" }).body);
  for (const b of one) assert.ok(!/\b1 papers\b/.test(b), `plural slipped through: ${b}`);
});
