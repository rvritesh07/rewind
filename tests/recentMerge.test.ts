// Recently viewed across devices (lib/recentMerge). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDrops, cleanGone, cleanPapers, cleanSearches, mergeRecent } from "../lib/recentMerge";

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
test("one paper removed on a device stays off the account, even when another device sends its old copy", () => {
  const had = mergeRecent({ p: [], s: [], c: 0 }, cleanPapers([{ id: A, title: "Data Mining", sub: "SKMU", at: 100 }, { id: B, title: "Economics", sub: "SKMU", at: 200 }]), []);
  // the phone sends the list it has left, plus the one it removed
  const next = mergeRecent(had, cleanPapers([{ id: B, title: "Economics", sub: "SKMU", at: 200 }]), [], 0, cleanDrops([{ id: A, at: 100 }]));
  assert.deepEqual(next.p.map((x) => x.id), [B]);
  // the laptop still holds the old copy and syncs later, with no removal of its own: it stays out
  const later = mergeRecent(next, cleanPapers([{ id: A, title: "Data Mining", sub: "SKMU", at: 100 }, { id: B, title: "Economics", sub: "SKMU", at: 200 }]), []);
  assert.deepEqual(later.p.map((x) => x.id), [B]);
  // opened again afterwards (a newer view): back on the list
  assert.deepEqual(mergeRecent(later, cleanPapers([{ id: A, title: "Data Mining", sub: "SKMU", at: 300 }]), []).p.map((x) => x.id), [A, B]);
  // an older page sends a bare id: the account's own time for that paper is used
  assert.deepEqual(mergeRecent(had, [], [], 0, cleanDrops([A])).d, { [A]: 100 });
  // a clear covers the removals made before it, so they are forgotten
  assert.deepEqual(mergeRecent(next, [], [], 500).d, {});
});
test("bad removals from a device or the stored copy are dropped", () => {
  assert.deepEqual(cleanDrops(["nope", A, 7, { id: B, at: "9" }]), [{ id: A, at: 0 }, { id: B, at: 9 }]);
  assert.deepEqual(cleanGone({ [A]: 100, nope: 5, [B]: "x" }), { [A]: 100 });
  assert.deepEqual(cleanGone("x"), {});
});
