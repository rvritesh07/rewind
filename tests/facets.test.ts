// The finder's catalog (workers/data/src/facets): papers counted, named from the small tables, in GROUP BY's order. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { facets } from "../workers/data/src/facets";

const fakeDb = (tables: Record<string, unknown>[][]) => ({ prepare: () => ({}), batch: async () => tables.map((results) => ({ results })) });

test("names each count, drops switched-off branches, sorts like SQLite", async () => {
  const out = await facets(fakeDb([
    [{ subject_id: "s2", year: 2020, variant: "Main exam", n: 2 }, { subject_id: "s1", year: 2019, variant: null, n: 1 }, { subject_id: "s1", year: 2018, variant: "Main exam", n: 3 }, { subject_id: "off", year: 2020, variant: "Main exam", n: 9 }],
    [{ id: "s1", program_id: "p1", name: "Maths", name_hi: null }, { id: "s2", program_id: "p1", name: "Biology", name_hi: "जीव" }, { id: "off", program_id: "gone", name: "X", name_hi: null }],
    [{ id: "p1", body_id: "b1", name: "Class 12", name_hi: null }],
    [{ id: "b1", category_id: "school-boards", name: "Central Board", short_name: null, name_hi: null }],
    [{ id: "school-boards" }],
  ]));
  assert.deepEqual(out.map((r) => [r.subject_id, r.year, r.variant, r.n, r.body_short]), [
    ["s1", 2018, "Main exam", 3, "Central Board"], ["s1", 2019, null, 1, "Central Board"], ["s2", 2020, "Main exam", 2, "Central Board"],
  ]);
});
