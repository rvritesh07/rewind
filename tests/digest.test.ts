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

test("one new paper never reads as '1 papers', whichever week's script is up", () => {
  for (let d = 0; d < 12; d++) {
    const at = new Date(Date.UTC(2026, 0, 1 + d));
    const e = weeklyPapers({ name: "Ritesh", total: 1, rows: [], top: "BCA · SKMU", at });
    const all = [e.subject, e.preheader, ...(e.chat?.bubbles || []), e.chat?.last || ""].join(" ");
    assert.ok(!/\b1 papers\b/.test(all), `plural on day ${d}: ${all}`);
  }
});

test("the email is an update, so unsubscribing stops it", () => {
  const e = weeklyPapers({ total: 4, rows: [], top: null });
  assert.equal(e.kind, "update"); // "essential" would keep mailing people who opted out
  assert.ok(e.chat, "the weekly email is the chat shape");
});

test("a week with no busiest course still reads as a sentence", () => {
  for (let d = 0; d < 12; d++) {
    const e = weeklyPapers({ total: 5, rows: [], top: null, at: new Date(Date.UTC(2026, 0, 1 + d)) });
    for (const b of [...e.chat!.bubbles, e.chat!.last]) {
      assert.ok(!/\bnull\b|undefined|  |\s,|,\s*\./.test(b), `day ${d} left a hole: ${b}`);
    }
  }
});

test("the whole conversation changes week to week, then comes back round", () => {
  const script = (d: number) => { const e = weeklyPapers({ total: 9, rows: [], top: "BCA · SKMU", at: new Date(Date.UTC(2026, 0, 1 + d)) }); return e.subject + "|" + e.chat!.bubbles.join("|"); };
  const six = [0, 1, 2, 3, 4, 5].map(script);
  assert.equal(new Set(six).size, 6);  // six weeks, six different conversations
  assert.equal(script(6), six[0]);     // then it repeats
});

test("the name opens the chat and the course is named in it", () => {
  const e = weeklyPapers({ name: "Ritesh Kumar", total: 9, rows: [], top: "BCA · SKMU", at: new Date(Date.UTC(2026, 0, 1)) });
  assert.match(e.chat!.bubbles[0], /^Ritesh,/);
  assert.ok(e.chat!.bubbles.join(" ").includes("BCA · SKMU"));
  const html = renderEmail(e), text = renderText(e);
  assert.ok(html.includes("BCA · SKMU") && text.includes("BCA · SKMU"));
  assert.ok(html.includes("Unsubscribe") && !html.includes("undefined"));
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
