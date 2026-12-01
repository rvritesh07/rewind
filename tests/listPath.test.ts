// Readable list addresses. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { listPaths } from "../lib/listPath";
import type { Facet } from "../lib/types";

const f = (b: string, bs: string, g: string, gn: string, s: string, sn: string): Facet => ({ category_id: "c", body_id: b, body: bs, body_short: bs, body_hi: null, program_id: g, program: gn, program_hi: null, subject_id: s, subject: sn, subject_hi: null, year: 2025, n: 1 });
const facets = [f("b1", "SKMU", "g1", "BCA", "s1", "Software Engineering"), f("b1", "SKMU", "g1", "BCA", "s2", "Design & Analysis of Algorithm"), f("b2", "CBSE", "g2", "Class 12", "s3", "Physics")];

test("board, course and subject get readable words, and come back to the same ids", () => {
  const P = listPaths(facets);
  assert.equal(P.path({ body: "b1", program: "g1", subject: "s2" }), "/pyq/skmu/bca/design-analysis-of-algorithm");
  assert.deepEqual(P.ids(["skmu", "bca"]), { body: "b1", program: "g1" });
  assert.deepEqual(P.ids(["cbse", "class-12", "physics"]), { body: "b2", program: "g2", subject: "s3" });
});
test("unknown words find nothing", () => {
  assert.equal(listPaths(facets).ids(["skmu", "mca"]), null);
});
test("two boards with the same short name stay apart", () => {
  const P = listPaths([...facets, f("b9", "SKMU", "g9", "BA", "s9", "History")]);
  assert.notEqual(P.path({ body: "b1" }), P.path({ body: "b9" }));
});
