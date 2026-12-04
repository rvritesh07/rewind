// Which exam season's hub the guide job makes (scripts/guides.ts season). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { season } from "../scripts/guides";

test("the coming exam season", () => {
  assert.equal(season(new Date("2026-10-05"))?.slug, "december-2026-semester-exams");
  assert.equal(season(new Date("2026-12-04"))?.slug, "board-exams-2027");
  assert.equal(season(new Date("2027-02-10"))?.slug, "board-exams-2027");
  assert.equal(season(new Date("2027-04-01"))?.slug, "summer-2027-semester-exams");
  assert.equal(season(new Date("2027-07-15")), null);
});
