// Where a paper is filed, from its printed header (lib/rebuild/identify): every upload and crawled paper goes through
// this. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { identify, type CatBody } from "../lib/rebuild/identify";
import type { PaperContent } from "../lib/rebuild/types";

const lines = (t: string[]) => t.map((text) => ({ text, page: 1, size: 10 }));
const empty = { v: 1, instructions: [], sections: [] } as unknown as PaperContent;
const bodies: CatBody[] = [{ id: "b1", category_id: "universities", name: "University of Mumbai", short_name: "MU", name_hi: null },
  { id: "b2", category_id: "universities", name: "Ranchi University", short_name: null, name_hi: null }];

test("a clear header names the university, year, semester and subject", () => {
  const id = identify(lines(["UNIVERSITY OF MUMBAI", "B.Sc Computer Science Semester III", "Subject: Data Structures", "Examination November 2023"]), empty, "x.pdf", { bodies, programs: [], subjects: [] }, 2026);
  assert.deepEqual([id.body_id, id.year, id.variant, id.subjectName, id.confident], ["b1", 2023, "Semester 3", "Data Structures", true]);
});
test("a header that names nothing is never published as sure", () => {
  const id = identify(lines(["Some College", "Question paper"]), empty, "x.pdf", { bodies, programs: [], subjects: [] }, 2026);
  assert.equal(id.body_id, null); assert.equal(id.year, null); assert.equal(id.confident, false);
});
