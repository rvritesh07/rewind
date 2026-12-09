// How one of Revi's answers is cut into blocks (components/revi/mdParse), above all the fenced blocks that carry a
// diagram — an answer is parsed again on every new piece while it streams, so a half-written fence must not break it.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "../components/revi/mdParse";

const F = "`".repeat(3);
const kinds = (s: string) => parse(s).map((b) => b.t);

test("a finished diagram becomes one closed code block, and the text around it stays its own", () => {
  const md = `The water cycle has four stages.\n\n${F}mermaid\nflowchart TD\n  A[Evaporation] --> B[Condensation]\n${F}\n\nEach stage feeds the next.`;
  assert.deepEqual(kinds(md), ["p", "code", "p"]);
  const b = parse(md)[1];
  assert.equal(b.t === "code" && b.lang, "mermaid");
  assert.equal(b.t === "code" && b.done, true);
  assert.equal(b.t === "code" && b.code, "flowchart TD\n  A[Evaporation] --> B[Condensation]");
});

test("a fence still being written is marked unfinished, so nothing is drawn from half a diagram", () => {
  const half = parse(`Here it is:\n\n${F}mermaid\nflowchart TD\n  A[Evap`)[1];
  assert.equal(half.t === "code" && half.done, false);
  assert.equal(half.t === "code" && half.lang, "mermaid");
});

test("a fence with no language is kept as plain code, not as a diagram", () => {
  const b = parse(`${F}\nSELECT * FROM papers;\n${F}`)[0];
  assert.equal(b.t === "code" && b.lang, "");
});

test("a paragraph ends where a fence starts", () => {
  assert.deepEqual(kinds(`The stages are below.\n${F}mermaid\ngraph LR\n  A --> B\n${F}`), ["p", "code"]);
});

test("the blocks that were there before still parse the same way", () => {
  assert.deepEqual(kinds("## Heading\n\n- one\n- two\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n$$x^2$$\n\n> note"),
    ["h", "list", "table", "math", "quote"]);
});
