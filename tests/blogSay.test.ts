// What the voice is given to read: words only, tables as sentences, nothing too long at once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bits, spoken } from "../lib/blogSay";

test("an article becomes sentences to read aloud", () => {
  const said = spoken({ title: "Plan your week", description: "A short one", body: "## Start\n\nSee **[NTA](https://nta.ac.in/x)** at nta.ac.in, ₹29 [now]\n\n1. One\n2. Two\n\n| Exam | Date | Change |\n|---|---|---|\n| JEE | 20 January | |\n\n![x](/blog/a.jpg)\n\nhttps://youtu.be/dQw4w9WgXcQ\n\n---\n\n```\nMake a quiz\n```" });
  assert.deepEqual(said.map((s) => s.text), ["Plan your week.", "A short one.", "Start.", "See NTA at nta dot ac dot in, 29 rupees now.", "1: One. 2: Two.", "JEE: Date, 20 January.", "Make a quiz."]);
  assert.ok(said.every((s) => s.gap > 0));
  const long = "This is version 4.6 of it. ".repeat(60); assert.ok(bits(long).every((b) => b.length <= 320)); assert.equal(bits(long).join(" "), long.trim());
});
