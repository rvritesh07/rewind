// Revi's mic (app/api/ai/hear) spends the account's Workers AI allowance, so nobody signed out may reach the model.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/ai/hear/route";

test("a clip without a sign-in is refused before anything is counted or run", async () => {
  const r = await POST(new Request("http://x/api/ai/hear", { method: "POST", body: new Uint8Array(5000) }));
  assert.equal(r.status, 401);
  assert.equal((await r.json()).error, "signin");
});
