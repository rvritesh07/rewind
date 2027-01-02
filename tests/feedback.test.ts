// What a browser may send as feedback. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanFeedback } from "../lib/feedbackTable";

const k = "3f2b8c1e-0a4d-4e6b-9a77-1c2d3e4f5a6b";
test("stars are whole numbers from 1 to 5, and need the rating's key", () => {
  for (const score of [0, 6, 4.5, "5", null]) assert.equal(cleanFeedback({ kind: "star", k, score }), null);
  assert.equal(cleanFeedback({ kind: "star", score: 5 }), null);
  assert.equal(cleanFeedback({ kind: "star", k, score: 5 })?.score, 5);
});
test("a reason must fit the rating: praise on 4 and 5, a problem on 3 and below", () => {
  assert.equal(cleanFeedback({ kind: "star", k, score: 5, reason: "fast" })?.reason, "fast");
  assert.equal(cleanFeedback({ kind: "star", k, score: 2, reason: "fast" })?.reason, null);
  assert.equal(cleanFeedback({ kind: "star", k, score: 2, reason: "toString" })?.reason, null);
  assert.equal(cleanFeedback({ kind: "star", k, score: 3, reason: ["other", "slow"] })?.reason, "slow,other");
});
test("several reasons can be picked; each is kept once, and only the ones that exist", () => {
  assert.equal(cleanFeedback({ kind: "star", k, score: 5, reason: ["free", "fast", "fast", "hard", "x,y", 7] })?.reason, "fast,free");
  assert.equal(cleanFeedback({ kind: "star", k, score: 5, reason: [] })?.reason, null);
  assert.equal(cleanFeedback({ kind: "paper", paper: k, score: -1, reason: ["missing", "blurry"] })?.reason, "blurry,missing");
});
test("words are only ever shareable when the student said so, and never published by the browser", () => {
  assert.equal(cleanFeedback({ kind: "star", k, score: 5, note: "Nice" })?.pub, null);
  assert.equal(cleanFeedback({ kind: "star", k, score: 5, note: "Nice", show: 2 })?.pub, null);
  assert.equal(cleanFeedback({ kind: "star", k, score: 5, note: " ", show: true })?.pub, null);
  assert.equal(cleanFeedback({ kind: "star", k, score: 5, note: "Nice", show: true })?.pub, 1);
});
test("a paper answer is up or down, on a real paper id", () => {
  assert.equal(cleanFeedback({ kind: "paper", paper: k, score: 5 }), null);
  assert.equal(cleanFeedback({ kind: "paper", paper: "x", score: 1 }), null);
  assert.equal(cleanFeedback({ kind: "paper", paper: k, score: -1, reason: "blurry" })?.reason, "blurry");
});
