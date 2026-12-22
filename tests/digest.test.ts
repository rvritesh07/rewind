import { test } from "node:test";
import assert from "node:assert/strict";
import { daily } from "../workers/data/src/daily";
import { DAILY, WEEKLY } from "../lib/voice";
import { existsSync } from "node:fs";
import { renderEmail, renderText, weekly } from "../lib/emailTemplates";

const sunday = (i: number) => new Date(Date.UTC(2026, 11, 27 + i * 7, 12));

test("a different email every week, and each comes round again after all of them", () => {
  const s = Array.from({ length: WEEKLY.length }, (_, i) => weekly({ at: sunday(i) }).subject);
  assert.equal(new Set(s).size, WEEKLY.length);
  assert.equal(weekly({ at: sunday(WEEKLY.length) }).subject, s[0]);
});
test("every weekly email has its picture, a link, an unsubscribe and a text copy, and stops for people who unsubscribed", () => {
  for (let i = 0; i < WEEKLY.length; i++) for (const name of ["Ritesh Kumar", null]) {
    const e = weekly({ name, at: sunday(i) }), html = renderEmail(e, "https://x.test", "https://x.test/u"), text = renderText(e, "https://x.test/u");
    assert.equal(e.kind, "update"); // "essential" would keep mailing people who opted out
    if (e.poster) assert.ok(existsSync(new URL(`../public/email/w/${e.poster.id}.jpg`, import.meta.url)), e.poster.id);
    for (const t of [html, text]) { assert.ok(t.includes("https://x.test/u") && t.includes("/papers")); assert.ok(!/undefined|\bnull\b/.test(t)); assert.equal(t.includes("Ritesh,"), !!name); }
  }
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
test("a long email list goes out over as many runs as it needs, without an alert", async () => {
  const f = fake(); let n = 0, told = 0;
  for (let m = 0; m < 60; m += 5) await daily(f.db, () => { n++; return reply({ push: { students: 0, reached: 0 }, email: { more: n < 9 } })(); }, at(12, m), async () => { told++; });
  assert.deepEqual([n, told, f.last().ok], [9, 0, true]);
});
