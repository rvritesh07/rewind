// Short names students search with. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { fullAndShort, shortOf } from "../lib/util";

test("a real short name is used; a copy of the full name falls back to the known one", () => {
  assert.equal(shortOf({ body: "Sido Kanhu Murmu University", body_short: "SKMU" }), "SKMU");
  assert.equal(shortOf({ body: "University of Delhi", body_short: "University of Delhi" }), "DU");
  assert.equal(shortOf({ body: "Some College", body_short: "" }), null);
  assert.equal(fullAndShort({ body: "University of Delhi", body_short: "University of Delhi" }), "University of Delhi (DU)");
  assert.equal(fullAndShort({ body: "JEE Advanced", body_short: "JEE Advanced" }), "JEE Advanced");
});
