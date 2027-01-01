// When each Plus email is due (lib/plusRule plusMail). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { plusMail, type PlusRow } from "../lib/plusRule";

test("3 days before, the last day, ended, and one hello a week later: each once, and a missed day is caught up", () => {
  const until = "2026-12-31T13:19:29.000Z", end = Date.parse(until), run = (from: number, to: number, skip: number[] = []) => {
    const r: PlusRow = { until, warned: null, ended_mail: null }, got: string[] = [];
    for (let d = from; d <= to; d++) { if (skip.includes(d)) continue; const now = Date.UTC(2026, 11, 31 + d, 12), due = plusMail(r, now); if (!due) continue; got.push(`${d}:${due}`);
      if (due === "ending" || due === "last") r.warned = due === "last" ? `${until}|last` : until; else r.ended_mail = due === "back" ? `${until}|back` : until; }
    return got;
  };
  assert.deepEqual(run(-30, 30), ["-2:ending", "0:last", "1:ended", "8:back"]); assert.ok(end > 0);
  assert.deepEqual(run(-30, 30, [-2, 0, 1, 8]), ["-1:ending", "2:ended", "9:back"]);
  assert.equal(plusMail({ until: "2027-02-28T10:00:00.000Z", warned: until, ended_mail: until }, Date.parse("2027-02-26T12:00:00Z")), "ending"); // bought again: reminded again
});
