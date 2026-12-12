import { strict as a } from "node:assert";
import test from "node:test";
import { b64 } from "../lib/aiServer";

test("base64 matches Buffer for a short run", () => {
  const b = new Uint8Array([0, 1, 2, 250, 251, 255, 65, 66]);
  a.equal(b64(b), Buffer.from(b).toString("base64"));
});

test("base64 survives a payload bigger than one chunk", () => {
  const b = new Uint8Array(0x8000 * 2 + 1234);
  for (let i = 0; i < b.length; i++) b[i] = i % 256;
  a.equal(b64(b), Buffer.from(b).toString("base64"));
});
