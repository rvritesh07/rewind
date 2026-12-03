// Suspension lengths (lib/bans): a set number of days from now, or until someone lifts it. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { untilFor, FOREVER, bannedMessage } from "../lib/bans";

test("a suspension ends after its days, or never", () => {
  const now = Date.parse("2026-12-03T10:00:00Z");
  assert.equal(untilFor("1d", now), "2026-12-04T10:00:00.000Z");
  assert.equal(untilFor("30d", now), "2027-01-02T10:00:00.000Z");
  assert.equal(untilFor("forever", now), FOREVER);
  assert.match(bannedMessage(FOREVER), /suspended\./);
  assert.match(bannedMessage("2026-12-04T10:00:00.000Z"), /until 4 Dec 2026/);
});
