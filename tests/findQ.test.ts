// Revi's message box finds the question you ask about. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { findQ } from "../components/revi/findQ";

const qs = [{ n: "Q1", text: "Define a tree." }, { n: "2", text: "State Ohm's law and its limits." }, { n: "Q.3b", text: "Explain photosynthesis." }];
test("finds a question by number or by its words", () => {
  assert.equal(findQ(qs, "q2")?.n, "2");
  assert.equal(findQ(qs, "Question 1")?.n, "Q1");
  assert.equal(findQ(qs, "3b")?.n, "Q.3b");
  assert.equal(findQ(qs, "explain q 3b")?.n, "Q.3b");
  assert.equal(findQ(qs, "ohm's law")?.n, "2");
  assert.equal(findQ(qs, "Q9"), undefined);
  assert.equal(findQ(qs, "xy"), undefined);
});
