// Plus length after payments and refunds. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { plusEnd } from "../lib/plusRule";
import { PLANS } from "../lib/site";

const D = 86400_000, t0 = Date.parse("2026-12-01T10:00:00Z");
test("one payment gives its days; none gives nothing", () => {
  assert.equal(plusEnd([]), 0);
  assert.equal(plusEnd([{ at: "2026-12-01 10:00:00", days: 30 }]), t0 + 30 * D);
});
test("a second payment adds on top; refunding one removes exactly its days", () => {
  const a = { at: "2026-12-01 10:00:00", days: 30 }, b = { at: "2026-12-05 10:00:00", days: 90 };
  assert.equal(plusEnd([b, a]), t0 + 120 * D);
  assert.equal(plusEnd([a]), t0 + 30 * D); // b refunded
  assert.equal(plusEnd([b]), t0 + 94 * D); // a refunded: b runs from its own payment day
});
test("a payment after Plus ran out starts fresh", () => {
  assert.equal(plusEnd([{ at: "2026-01-01 00:00:00", days: 30 }, { at: "2026-12-01 10:00:00", days: 30 }]), t0 + 30 * D);
});
test("the longer plan costs less than the same time bought month by month", () => {
  const [month, exam] = PLANS;
  assert.ok(exam.price < month.price * (exam.days / month.days), `₹${exam.price}`);
});
