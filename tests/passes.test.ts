// Free papers a day, then an ad. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, istDay } from "../lib/passRule";

test("a paper already opened stays open, free or by an ad", () => {
  assert.deepEqual(decide("free", 2, 2), { ok: true, via: "free", n: 2, of: 2, take: false });
  assert.equal(decide("ad", 9, 2).ok, true);
});
test("a new paper uses one of today's free ones while any are left", () => {
  assert.deepEqual(decide(undefined, 1, 2), { ok: true, via: "free", n: 2, of: 2, take: true });
});
test("no free ones left: locked", () => {
  assert.deepEqual(decide(undefined, 2, 2), { ok: false, n: 2, of: 2, take: false });
});
test("the day turns at midnight in India, not UTC", () => {
  assert.equal(istDay(Date.parse("2026-12-01T18:29:00Z")), "2026-12-01");
  assert.equal(istDay(Date.parse("2026-12-01T18:31:00Z")), "2026-12-02");
});
