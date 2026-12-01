// Plus checkout: Razorpay's payment signature. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { hmacHex, same } from "../lib/plusSign";

test("the signature matches Razorpay's order_id|payment_id HMAC, and a changed one fails", async () => {
  const want = createHmac("sha256", "test_secret").update("order_ABC123|pay_XYZ789").digest("hex");
  const got = await hmacHex("test_secret", "order_ABC123|pay_XYZ789");
  assert.ok(same(got, want));
  assert.ok(!same(got, want.replace(/.$/, (c) => (c === "0" ? "1" : "0"))));
  assert.ok(!same(got, want.slice(1)));
});
