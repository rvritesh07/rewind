import { test } from "node:test";
import assert from "node:assert/strict";
import { DAILY } from "../lib/voice";
import { daily } from "../workers/data/src/daily";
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

test("the daily notification fits a phone and changes every day for three weeks", () => {
  assert.ok(DAILY.length >= 21);
  assert.equal(new Set(DAILY.map((m) => m.title + m.body)).size, DAILY.length);
  for (const m of DAILY) { assert.ok(m.title.length <= 34, m.title); assert.ok(m.body.length <= 96, m.body); }
});

// the timer's side (workers/data/src/daily.ts), with a stand-in for the one database row it keeps
const fake = () => { let v: string | null = null; return { db: { prepare: (sql: string) => ({ first: async () => (v ? { v } : null), bind: (x: string) => ({ run: async () => { if (sql.startsWith("INSERT")) v = x; } }) }) } as never, last: () => JSON.parse(v!) }; };
const reply = (b: unknown, status = 200) => async () => new Response(typeof b === "string" ? b : JSON.stringify(b), { status });
const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 22, h, m));

test("the daily run goes once, and not before 5.30pm in India", async () => {
  const f = fake(); let n = 0; const call = async () => { n++; return reply({ push: { students: 9, reached: 9 }, email: {} })(); };
  await daily(f.db, call, at(11, 55)); assert.equal(n, 0);
  await daily(f.db, call, at(12)); await daily(f.db, call, at(12, 5)); assert.equal(n, 1);
  assert.equal(f.last().ok, true);
});
test("a blocked or failed run is tried again, tells Ritesh once, and stops at six", async () => {
  for (const call of [reply("<html>Just a moment</html>", 403), reply({ push: { error: "x" } }), reply({ push: { students: 9, reached: 0 } })]) {
    const f = fake(); let told = 0, n = 0;
    for (let m = 0; m < 55; m += 5) await daily(f.db, () => { n++; return call(); }, at(12, m), async () => { told++; });
    assert.deepEqual([n, told, f.last().ok], [6, 1, false]);
  }
});
