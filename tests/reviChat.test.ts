// A saved Revi chat (lib/reviChat): what a browser sends is cleaned before it is stored. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { chatTitle, cleanChat } from "../lib/reviChat";

test("only well-formed turns survive, and the newest are the ones kept", () => {
  assert.deepEqual(cleanChat([{ q: "a", a: "b" }, { q: "", a: "x" }, { q: "c" }, null, "nope"]), [{ q: "a", a: "b" }]);
  assert.deepEqual(cleanChat("not a chat"), []);
  const many = Array.from({ length: 50 }, (_, i) => ({ q: `q${i}`, a: `a${i}` }));
  const kept = cleanChat(many, 40);
  assert.equal(kept.length, 40);
  assert.deepEqual(kept[kept.length - 1], { q: "q49", a: "a49" }); // the last answer is never the one dropped
});

test("a chat too big for its row loses its oldest turns, not its newest", () => {
  const big = Array.from({ length: 6 }, (_, i) => ({ q: `q${i}`, a: "x".repeat(900) }));
  const kept = cleanChat(big, 40, 2500);
  assert.ok(kept.length < 6 && kept.length >= 1);
  assert.equal(kept[kept.length - 1].q, "q5");
});

test("the chat is named after its first question", () => {
  assert.equal(chatTitle([{ q: "  What is photosynthesis? ", a: "…" }]), "What is photosynthesis?");
  assert.equal(chatTitle([]), "Chat with Revi");
  assert.ok(chatTitle([{ q: "x".repeat(100), a: "…" }]).endsWith("…"));
});
