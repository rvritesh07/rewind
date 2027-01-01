// The admin's "Worth knowing" lines: they say what the numbers say, and stay quiet when there's too little to go on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { insights } from "../lib/insights";

const base = { days: 30, limit: 3, since: "2026-12-01", prev: "2026-11-01" } as Parameters<typeof insights>[0];
test("says nothing without data", () => assert.deepEqual(insights(base), []));
test("the download limit, and who paid", () => {
  const say = (paid: number) => insights({ ...base, hit: [{ students: 88, could: 76, back: 7, paid }] })[0].t;
  assert.equal(say(0), "88 students used up all 3 free downloads in a day. None of them paid, and 7 of 76 came back on another day.");
  assert.match(say(2), /2 of them paid/);
});
test("growth is measured against the days before, and only with enough of them", () => {
  const s = (was: number, now: number) => insights({ ...base, signups: [{ d: "2026-11-20", n: was }, { d: "2026-12-20", n: now }] }).map((i) => i.t);
  assert.match(s(100, 150)[0], /up 50%/); assert.match(s(100, 50)[0], /down 50%/); assert.deepEqual(s(3, 150), []);
});
