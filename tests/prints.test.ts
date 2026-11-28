// Duplicate papers: near copies share a band, the distance counts differing bits. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { bandsOf, hamming } from "../lib/prints.core";

test("hamming counts differing bits", () => {
  assert.equal(hamming("0000000000000000", "0000000000000000"), 0);
  assert.equal(hamming("0000000000000000", "000000000000000f"), 4);
  assert.equal(hamming("ffffffffffffffff", "0000000000000000"), 64);
});
test("hashes up to 7 bits apart always share a band", () => {
  const a = "a1b2c3d4e5f60718";
  let x = BigInt(`0x${a}`); for (const bit of [0, 9, 18, 27, 36, 45, 54]) x ^= 1n << BigInt(bit); // 7 bits, one per band
  const b = x.toString(16).padStart(16, "0");
  assert.equal(hamming(a, b), 7);
  assert.ok(bandsOf(a).some((k) => bandsOf(b).includes(k)));
});
