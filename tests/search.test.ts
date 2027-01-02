// The paper search: how students really type (most of these are from Admin → Searches). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { askedFor, find, groups, makeIndex } from "../lib/paperSearch";
import type { Facet } from "../lib/types";

const FULL: Record<string, [string, string]> = { JAC: ["Jharkhand Academic Council", "school-boards"], CBSE: ["Central Board of Secondary Education", "school-boards"], "Bihar Board": ["Bihar School Examination Board", "school-boards"],
  "UP Board": ["Uttar Pradesh Madhyamik Shiksha Parishad", "school-boards"], SKMU: ["Sido Kanhu Murmu University", "universities"], BPSC: ["Bihar Public Service Commission", "govt-jobs"], JPSC: ["Jharkhand Public Service Commission", "govt-jobs"] };
const f = (short: string, program: string, subject: string, year: number, n = 1, variant = "Main exam"): Facet => { const [body, category_id] = FULL[short] || [short, "universities"]; return {
  category_id, body_id: short, body, body_short: short, body_hi: null, program_id: `${short}-${program}`, program, program_hi: null,
  subject_id: `${short}-${program}-${subject}`, subject, subject_hi: null, year, variant, n }; };
const ix = makeIndex(groups([f("JAC", "Class 10", "Mathematics", 2023, 30), f("JAC", "Class 10", "Mathematics", 2024, 20), f("JAC", "Class 10", "Science", 2023, 30), f("JAC", "Class 10", "Social Science", 2023, 20),
  f("JAC", "Class 12", "Physics", 2024, 30), f("CBSE", "Class 12", "Chemistry", 2022, 40), f("CBSE", "Class 12", "Accountancy", 2023, 40), f("CBSE", "Class 12", "Political Science", 2023, 20),
  f("UP Board", "Class 12", "Physics", 2023, 30), f("Bihar Board", "Class 10", "Science", 2024, 20, "Supplementary exam"), f("Bihar Board", "D.El.Ed.", "Proficiency in English (F-9)", 2024),
  f("Bikaner Technical University", "MBA", "Security Analysis & Portfolio Management", 2025, 1, "Semester 3"), f("Rajasthan Technical University, Kota", "B.Tech 1st Year", "Engineering Mathematics I", 2024, 9, "Semester 1"),
  f("SKMU", "B.A.", "Political Science (CORE-11)", 2024, 3, "Semester 5"), f("SKMU", "UG (FYUGP)", "History (MJ-12)", 2025, 2, "Semester 6"), f("SKMU", "UG (FYUGP)", "History (MN-1)", 2025, 1, "Semester III"), f("SKMU", "BCA", "Data Mining", 2026, 3, "Semester 6"),
  f("BPSC", "School Teacher (TRE) Class 9–10", "Persian", 2024, 1, "TRE 3.0"), f("JPSC", "Combined Civil Services (Main)", "Paper VI General Science", 2024)]));
/** The lists found, as "board / class / subject". */
const got = (q: string) => [...new Set(find(ix, q).hits.map(({ g }) => `${g.body_short.split(" ")[0]} / ${g.program} / ${g.subject}`))];
const top = (q: string) => got(q)[0];

test("the search this was built for: Hinglish, a stray quote, initials, and honest about what isn't there", () => {
  const r = find(ix, 'b"tu ka science ka paper'); assert.deepEqual(got('b"tu ka science ka paper'), ["Bikaner / MBA / Security Analysis & Portfolio Management"]); assert.deepEqual(r.missed, ["science"]);
  assert.deepEqual(find(ix, "btu mba ka paper do bhai").missed, []);
});
test("small talk is ignored, and alone finds nothing", () => {
  assert.deepEqual(got("class 10 ka jac board ka maths ka question answer"), ["JAC / Class 10 / Mathematics"]);
  for (const q of ["hello", "what is", "paper", "hi what are you doing.", "bnnnnnn", "asdfgh", "p"]) assert.deepEqual(got(q), [], q);
});
test("short forms, Hindi and word starts", () => {
  assert.deepEqual(got("jac 10 maths"), ["JAC / Class 10 / Mathematics"]); assert.deepEqual(got("chem"), ["CBSE / Class 12 / Chemistry"]);
  assert.deepEqual(got("यूपी बोर्ड 12वीं भौतिकी"), ["UP / Class 12 / Physics"]); assert.deepEqual(got("जैक 10 विज्ञान")[0], "JAC / Class 10 / Science");
});
test("boards by nickname: bseb, jharkhand board (not JPSC), rtu, deled", () => {
  assert.deepEqual(got("bseb deled"), ["Bihar / D.El.Ed. / Proficiency in English (F-9)"]); assert.ok(got("jharkhand board").every((x) => x.startsWith("JAC")));
  assert.deepEqual(got("rtu maths"), ["Rajasthan / B.Tech 1st Year / Engineering Mathematics I"]);
});
test("slips of spelling, by letters and by sound", () => {
  for (const [q, want] of [["phisics jac", "JAC / Class 12 / Physics"], ["chemsitry", "CBSE / Class 12 / Chemistry"], ["acountancy", "CBSE / Class 12 / Accountancy"], ["calss 10 jharkhand bord sainec", "JAC / Class 10 / Science"], ["sknu data mining", "SKMU / BCA / Data Mining"]]) assert.equal(top(q), want, q);
  assert.deepEqual(find(ix, "jac 10 sainec").fixed, [["sainec", "science"]]);
});
test("words students really typed wrong, and a code nobody has", () => {
  assert.equal(top("jac borth 10 maths"), "JAC / Class 10 / Mathematics"); assert.deepEqual(find(ix, "jac 10 maths fenal exam").missed, []);
  assert.deepEqual(find(ix, "physics history mj 12").hits.map(({ g }) => g.subject), ["History (MJ-12)"]); assert.deepEqual(find(ix, "physics history mj 12").missed, ["physics"]);
});
test("two words typed as one", () => { assert.deepEqual(got("class 10th jacmath"), ["JAC / Class 10 / Mathematics"]); assert.deepEqual(got("skmupolitical science sem 5 exam paper"), ["SKMU / B.A. / Political Science (CORE-11)"]); });
test("class, semester and paper numbers don't mix", () => {
  assert.ok(got("12").every((x) => x.includes("Class 12"))); assert.deepEqual(got("skmu history mj 12"), ["SKMU / UG (FYUGP) / History (MJ-12)"]);
  assert.deepEqual(got("skmu 3rd sem history minor"), ["SKMU / UG (FYUGP) / History (MN-1)"]); assert.deepEqual(got("bpsc tri 3 9-10 class farsi paper"), ["BPSC / School Teacher (TRE) Class 9–10 / Persian"]);
});
test("years: one, a batch, a range; a year we don't have still shows the rest, and says so", () => {
  assert.deepEqual(find(ix, "jac maths 2024").years, [2024, 2024]); assert.deepEqual(find(ix, "skmu bca sem 6 2022-26").years, [2022, 2026]); assert.deepEqual(find(ix, "jac 10 2016 to 2026").years, [2016, 2026]);
  const r = find(ix, "jac 10 maths 2011"); assert.equal(r.years, undefined); assert.deepEqual(r.missed, ["2011"]); assert.equal(r.hits.length, 1);
});
test("a subject under another name", () => assert.deepEqual(got("class 10 jac board history"), ["JAC / Class 10 / Social Science"]));
test("exams we don't have are never passed off as ones we do", () => { assert.deepEqual(got("ctet"), []); assert.deepEqual(got("nimcet"), []); assert.deepEqual(find(ix, "neet physics").missed, ["neet"]); });
test("session words", () => assert.deepEqual(got("supplementary"), ["Bihar / Class 10 / Science"]));
test("the home page's papers follow what students search, and one search repeated all day doesn't decide it", () => {
  const ids = askedFor(ix, [{ q: "btu mba", n: 500 }, { q: "jac 10 maths", n: 4 }, { q: "class 10th jacmath", n: 3 }, { q: "hello", n: 90 }, { q: "ctet", n: 50 }, { q: "samester 6", n: 50 }]);
  assert.deepEqual(ids, ["JAC-Class 10-Mathematics", "Bikaner Technical University-MBA-Security Analysis & Portfolio Management"]);
});
test("a search with no results fills the request form", async () => {
  const { requestFromSearch } = await import("../lib/paperSearch");
  const cat = [{ body: "Jharkhand Academic Council", body_short: "JAC" }, { body: "JEE Main", body_short: "JEE Main" }];
  assert.deepEqual(requestFromSearch("chemistry jac 12 2019", cat), { body: "JAC", course: "Class 12", subject: "Chemistry", year: "2019" });
  assert.deepEqual(requestFromSearch("jee main physics", cat), { body: "JEE Main", course: "", subject: "Physics", year: "" });
  assert.deepEqual(requestFromSearch("Class 12th physics JAC", cat), { body: "JAC", course: "Class 12", subject: "Physics", year: "" });
  assert.deepEqual(requestFromSearch("btu ka science ka paper", [{ body: "Bikaner Technical University", body_short: "Bikaner Technical University" }]), { body: "Bikaner Technical University", course: "", subject: "Science", year: "" });
  assert.deepEqual(requestFromSearch("history of india", cat), { body: "", course: "", subject: "History of India", year: "" });
  assert.deepEqual(requestFromSearch("SSC", cat), { body: "SSC", course: "", subject: "", year: "" }); // the exam, not a subject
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
