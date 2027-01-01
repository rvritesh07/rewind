import { strict as a } from "node:assert";
import { readdirSync } from "node:fs";
import test from "node:test";
// @ts-expect-error plain ESM script, no types
import { whenFor } from "../scripts/social/send.mjs";

const NOW = Date.parse("2026-01-05T12:45:00Z"); // the evening run, 6:15 pm IST on the 5th

test("the evening run takes tonight's post and tomorrow morning's story", () => {
  a.equal(whenFor("post-2026-01-05", NOW), "2026-01-05T14:00:00.000Z");
  a.equal(whenFor("story-2026-01-06", NOW), "2026-01-06T03:30:00.000Z");
});

test("later ones wait, and an old file never posts again", () => {
  a.equal(whenFor("post-2026-01-07", NOW), null); a.equal(whenFor("story-2026-01-07", NOW), null);
  a.equal(whenFor("post-2026-01-03", NOW), null); a.equal(whenFor("post-2025-12-12", NOW), null);
});

test("one missed by a late run goes out straight away", () => {
  a.equal(whenFor("story-2026-01-05", NOW), new Date(NOW + 120_000).toISOString());
});

test("a name without a date is refused", () => { a.throws(() => whenFor("post-today", NOW), /name it like/); });

test("every picture in the queue has its caption and a name that works", () => {
  const files = readdirSync("scripts/social/queue"); const jpg = files.filter((f) => f.endsWith(".jpg"));
  for (const f of jpg) { a.ok(files.includes(f.replace(".jpg", ".txt")), f); whenFor(f.slice(0, -4), NOW); }
  a.equal(files.length, jpg.length * 2);
});
