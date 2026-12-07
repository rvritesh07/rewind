// Revi's chat spends the answer model, so nobody signed out may reach it; and the chat history it sends is bounded.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/ai/chat/route";
import { chatInput } from "../lib/revi/prompt";

test("a chat question without a sign-in is refused", async () => {
  const r = await POST(new Request("http://x/api/ai/chat", { method: "POST", body: JSON.stringify({ q: "What is osmosis?" }) }));
  assert.equal(r.status, 401);
});
test("earlier turns go before the new question; none means just the question", () => {
  assert.equal(chatInput("Why?", []), "Why?");
  assert.match(chatInput("Why?", [{ q: "What is osmosis?", a: "Water moves…" }]), /Student: What is osmosis\?\nRevi: Water moves…\n\nThe student now asks:\nWhy\?$/);
});
