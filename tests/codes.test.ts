// One-time email codes (lib/auth): always six digits, and spread evenly. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { sixDigits } from "../lib/auth";

test("codes are six digits and every first digit turns up about equally", () => {
  const first = new Array(10).fill(0);
  for (let i = 0; i < 20000; i++) { const c = sixDigits(); assert.match(c, /^\d{6}$/); first[+c[0]]++; }
  for (const n of first) assert.ok(n > 1700 && n < 2300, String(first));
});
