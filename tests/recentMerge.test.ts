// Recently viewed across devices (lib/recentMerge). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPapers, cleanSearches, mergeRecent } from "../lib/recentMerge";

const A = "3ccbc0bd-8e82-42ee-8c46-d9b832aa7ad1", B = "81852305-7858-4d45-909d-22c344b355a9";
test("laptop and phone lists merge newest first, one per paper, and a clear keeps older items gone", () => {
  const laptop = mergeRecent({ p: [], s: [], c: 0 }, cleanPapers([{ id: A, title: "Data Mining", sub: "SKMU", at: 100 }]), cleanSearches([{ q: "BCA SKMU", at: 100 }]));
  const both = mergeRecent(laptop, cleanPapers([{ id: B, title: "Economics", sub: "SKMU", at: 200 }, { id: A, title: "Data Mining", sub: "SKMU", at: 50 }]), cleanSearches([{ q: "bca skmu", at: 50 }]));
  assert.deepEqual(both.p.map((x) => [x.id, x.at]), [[B, 200], [A, 100]]);
  assert.deepEqual(both.s, [{ q: "BCA SKMU", at: 100 }]);
  const cleared = mergeRecent(both, [], [], 300);
  assert.deepEqual([cleared.p, cleared.s], [[], []]);
  assert.equal(mergeRecent(cleared, cleanPapers([{ id: A, title: "x", sub: "", at: 250 }]), []).p.length, 0); // a stale device can't bring it back
});
test("bad input from a device is dropped", () => {
  assert.deepEqual(cleanPapers([{ id: "../x", title: "a", at: 1 }, null, "x"]), []);
  assert.deepEqual(cleanSearches([{ q: "a" }, { q: 5 }]), []);
  assert.equal(cleanPapers("nope").length, 0);
});
