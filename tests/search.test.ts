// The paper search (MiniSearch): typos, short forms, Hindi and a typed year. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { findGroups, groups, makeIndex } from "../lib/paperSearch";
import type { Facet } from "../lib/types";

const f = (body_short: string, program: string, subject: string, year: number, n = 1, variant = "Main exam"): Facet => ({
  category_id: "boards", body_id: body_short, body: body_short, body_short, body_hi: null, program_id: `${body_short}-${program}`, program, program_hi: null,
  subject_id: `${body_short}-${program}-${subject}`, subject, subject_hi: null, year, variant, n });
const gs = groups([f("JAC", "Class 10", "Mathematics", 2023, 3), f("JAC", "Class 10", "Mathematics", 2024, 2), f("JAC", "Class 12", "Physics", 2024),
  f("CBSE", "Class 12", "Chemistry", 2022), f("CBSE", "Class 12", "Accountancy", 2023), f("JAC", "Class 10", "Science", 2023, 1, "Supplementary")]);
const ms = makeIndex(gs); const all = new Map(gs.map((g) => [g.id, g]));
const subjects = (q: string) => findGroups(ms, all, q).map((x) => x.g.subject);

test("short forms and word starts", () => {
  assert.deepEqual(subjects("jac 10 maths"), ["Mathematics"]);
  assert.deepEqual(subjects("chem"), ["Chemistry"]);
});
test("BSEB and deled, as students type them", () => {
  const b = groups([f("Bihar Board", "D.El.Ed.", "Proficiency in English (F-9)", 2024), f("Bihar Board", "Class 10", "English", 2024)]);
  assert.deepEqual(findGroups(makeIndex(b), new Map(b.map((g) => [g.id, g])), "bseb deled").map((x) => x.g.program), ["D.El.Ed."]);
});
test("typos are forgiven", () => {
  assert.deepEqual(subjects("phisics"), ["Physics"]);
  assert.deepEqual(subjects("chemsitry"), ["Chemistry"]);
  assert.deepEqual(subjects("acountancy"), ["Accountancy"]);
});
test("Hindi subject words", () => assert.deepEqual(subjects("भौतिकी 12"), ["Physics"]));
test("a typed year narrows instead of being searched", () => {
  const r = findGroups(ms, all, "jac maths 2024");
  assert.equal(r.length, 1); assert.equal(r[0].year, 2024); assert.equal(r[0].g.byYear[2024], 2);
  assert.deepEqual(subjects("chemistry 2024"), []);
});
test("numbers match whole", () => assert.ok(!subjects("1").length));
test("session words", () => assert.deepEqual(subjects("supplementary"), ["Science"]));
test("a search with no results fills the request form", async () => {
  const { requestFromSearch } = await import("../lib/paperSearch");
  const cat = [{ body: "Jharkhand Academic Council", body_short: "JAC" }, { body: "JEE Main", body_short: "JEE Main" }];
  assert.deepEqual(requestFromSearch("chemistry jac 12 2019", cat), { body: "JAC", course: "Class 12", subject: "Chemistry", year: "2019" });
  assert.deepEqual(requestFromSearch("jee main physics", cat), { body: "JEE Main", course: "", subject: "Physics", year: "" });
  assert.deepEqual(requestFromSearch("Class 12th physics JAC", cat), { body: "JAC", course: "Class 12", subject: "Physics", year: "" });
  assert.deepEqual(requestFromSearch("history of india", cat), { body: "", course: "", subject: "History of India", year: "" });
});
test("a word search shows 3 papers per list, then how many more", async () => {
  const { capPerList } = await import("../lib/paperSearch");
  const row = (sub: string, year: number) => ({ p: { subject_id: sub, variant: "Main exam", year } as import("../lib/types").Paper });
  const out = capPerList([2026, 2025, 2024, 2023, 2022].map((y) => row("jam", y)).concat([row("gate", 2026)]), 3);
  assert.deepEqual(out.map((r) => `${r.p.subject_id}${r.p.year}${r.p.more ? "+" + r.p.more : ""}`), ["jam2026", "jam2025", "jam2024+2", "gate2026"]);
});
test("the finder's catalog is built from the cached paper list", async () => {
  const { facetsFrom } = await import("../lib/catalogFromIndex");
  // papers: subject s1 2024 ×2, s1 2023, s2 2024, and one whose subject is switched off (no name)
  const index = { v: 1 as const, subs: ["s1", "s2", "off"], vars: ["Main exam"], langs: ["English"], ids: ["a", "b", "c", "d", "e"],
    rows: [0, 2024, 0, 0, 0, 1, 0, 2024, 0, 0, 0, 1, 0, 2023, 0, 0, 0, 1, 1, 2024, 0, 0, 0, 1, 2, 2024, 0, 0, 0, 1] };
  const nm = (s: string): [string, string, string, string, null, string, string, null, string, null] => ["boards", "jac", "Jharkhand Academic Council", "JAC", null, "jac12", "Class 12", null, s, null];
  const f = facetsFrom({ index, names: { s1: nm("Physics"), s2: nm("Chemistry") } });
  assert.deepEqual(f.map((x) => `${x.subject} ${x.year} ${x.n}`), ["Physics 2024 2", "Physics 2023 1", "Chemistry 2024 1"]);
});
