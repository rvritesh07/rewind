import { strict as a } from "node:assert";
import test from "node:test";
// @ts-expect-error plain ESM script, no types
import { whenFor } from "../scripts/social/send.mjs";

const JAN5 = Date.parse("2026-01-05T06:00:00Z"); // 11:30 am IST on the 5th

test("a post goes out at 7:30 pm IST on the day in its name", () => {
  a.equal(whenFor("post-2026-01-05", JAN5), "2026-01-05T14:00:00.000Z");
});

test("a story goes out at 9 am IST on the day in its name", () => {
  a.equal(whenFor("story-2026-01-06", JAN5), "2026-01-06T03:30:00.000Z");
});

test("a time already past publishes straight away instead of never", () => {
  a.equal(whenFor("story-2026-01-05", JAN5), new Date(JAN5 + 120_000).toISOString());
});

test("NOW publishes in two minutes whatever the name says", () => {
  a.equal(whenFor("post-2026-03-09", JAN5, true), new Date(JAN5 + 120_000).toISOString());
});

test("a name with -now- goes out straight away", () => {
  a.equal(whenFor("post-now-2026-03-09", JAN5), new Date(JAN5 + 120_000).toISOString());
});

test("a name without a date is refused", () => {
  a.throws(() => whenFor("post-today", JAN5), /date/);
});
