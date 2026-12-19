import { strict as a } from "node:assert";
import test from "node:test";
import { yearSpan } from "../lib/wanted";

test("years collapse to a span", () => {
  a.equal(yearSpan("2020,2023,2024"), "2020–2024");
  a.equal(yearSpan("2025"), "2025");
  a.equal(yearSpan("2024, 2024 , 2023"), "2023–2024");
});

test("junk years are dropped, not shown", () => {
  a.equal(yearSpan("2825"), "", "a typo outside 1950–2100 is not a year");
  a.equal(yearSpan("2023-2027"), "2023", "a range typed in one box reads as its first year");
  a.equal(yearSpan(null), "");
  a.equal(yearSpan(""), "");
  a.equal(yearSpan("all"), "");
});

test("the search term has to be worth matching on", async () => {
  const { wantedFor } = await import("../lib/wanted");
  a.equal(await wantedFor(""), 0);
  a.equal(await wantedFor("ba"), 0, "two letters would match half the list");
  a.equal(await wantedFor("  x "), 0);
});
