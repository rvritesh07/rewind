// Small checks for the text rules students and uploads depend on. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSubjectName, subjectKey } from "../lib/subjectName";
import { searchWords } from "../lib/searchWords";
import { allPages } from "../lib/allPages";

test("board file names become clean subject names, with the set kept apart", () => {
  assert.deepEqual(parseSubjectName("3-2(Mathematics Standard)"), { name: "Mathematics Standard", set: "30/3/2" });
  assert.equal(parseSubjectName("1 2-4-1 English (Lang. & Lit.) (1)").name, "English Language and Literature");
  assert.equal(parseSubjectName("1 2-4-1 English (Lang. & Lit.) (1)").set, "2/4/1");
  assert.equal(parseSubjectName("Phy (MN - 1A) (MN-1A)").name, "Physics (MN-1A)");
  assert.equal(parseSubjectName("HINDI (Elective)").name, "Hindi Elective");
});
test("same subject spelled two ways has one key", () => {
  assert.equal(subjectKey("Maths Basic"), subjectKey("Mathematics Basic"));
});
test("Hindi and short search words map to the stored names", () => {
  assert.equal(searchWords("गणित"), "math");
  assert.equal(searchWords("jac 10वीं गणित 2024"), "jac 10 math 2024");
  assert.equal(searchWords("जीव विज्ञान 2022"), "biology 2022");
  assert.equal(searchWords("class 12th physics question paper"), "12 physics");
  assert.equal(searchWords("sst 2023"), "social science 2023");
});
test("the sitemap's list is read after the last id, until a short page", async () => {
  const ids = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}` }));
  const asked: string[] = [];
  const got = await allPages(async ({ after }) => { asked.push(after); return ids.filter((r) => r.id > after).slice(0, 2); }, 2);
  assert.deepEqual(got.map((r) => r.id), ["p0", "p1", "p2", "p3", "p4"]);
  assert.deepEqual(asked, ["", "p1", "p3"]);
});
