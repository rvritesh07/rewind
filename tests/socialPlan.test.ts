// The daily Instagram post's pick (scripts/social/plan.mjs): each kind comes up as often as the week says, and each
// pool is shown in turn, so no item repeats before the whole pool has had its day. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error: a plain script of the Instagram job, which has no types
import { plan, istDay } from "../scripts/social/plan.mjs";

const week = ["ask", "photo", "shelf", "feature", "photo", "type", "paper"];
const day = (i: number) => new Date(Date.UTC(2026, 11, 8) + i * 864e5).toISOString().slice(0, 10);

test("a kind's items come up in turn, without gaps or repeats", () => {
  const seen: Record<string, number[]> = {};
  for (let i = 0; i < 70; i++) { const { kind, k } = plan(day(i), week); (seen[kind] ||= []).push(k); }
  assert.equal(seen.photo.length, 20); assert.equal(seen.paper.length, 10);
  for (const ks of Object.values(seen)) ks.slice(1).forEach((k, i) => assert.equal(k, ks[i] + 1));
});

test("the publish day is India's date", () => {
  assert.equal(istDay("2026-12-08T19:00:00Z"), "2026-12-09"); // 00:30 in India
  assert.equal(istDay("2026-12-08T14:00:00Z"), "2026-12-08");
});
