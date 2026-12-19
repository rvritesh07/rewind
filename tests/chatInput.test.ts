import { strict as a } from "node:assert";
import test from "node:test";
import { chatInput, STUDY_CHAT } from "../lib/revi/prompt";

// Every message carries the system prompt, the paper and the chat so far. That input is what the student waits
// through before the first word appears, so its size is a feature, not an implementation detail.
const turn = { q: "x".repeat(300), a: "y".repeat(900) };

test("what one message costs stays within reach of a free-tier model", () => {
  const sent = STUDY_CHAT.length + chatInput("Explain question 4", [turn, turn, turn], "p".repeat(4500)).length;
  a.ok(sent < 12_000, `a message sends ${sent} characters; it was ~17,000 when Revi felt slow`);
});

test("the paper and the thread still reach it", () => {
  const body = chatInput("Explain question 4", [{ q: "earlier", a: "answered" }], "Maths 2024\n1. Solve x");
  a.match(body, /Maths 2024/, "the paper's questions");
  a.match(body, /earlier/, "what was asked before");
  a.ok(body.endsWith("Explain question 4"), "the new question comes last");
});
