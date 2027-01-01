import { test } from "node:test";
import assert from "node:assert/strict";
import { courseKey, courseName, isCourse, pickCourse } from "../lib/courses";
import { skmuPlace } from "../scripts/merge-courses";

test("one course in many spellings is one course", () => {
  const same = (...xs: string[]) => assert.deepEqual([...new Set(xs.map(courseKey))].length, 1, xs.map((x) => `${x} → ${courseKey(x)}`).join("; "));
  same("B.A.", "BA", "Bachelor of Arts", "Bachelor of Arts (B.A.)", "B. A. DEGREE EXAMINATION", "B.A. (Sem-V)");
  same("M.A.", "MA", "Master of Art (M.A.)", "Master of Arts", "M.A DEGREE");
  same("B.Com", "B.Com.", "Bachelor of Commerce", "B.Com Part - I question paper");
  same("B.Ed. (Special Education (VI/ID))", "B.Ed. (Spl. Edn.)", "B.Ed. (Spl)", "B.Ed. SPECIAL EDUCATION (VI) (MR) DEGREE", "B.Ed. Spl. (VI)");
  same("M.Lib.I.Sc.", "M.Lib.I.Sc. DEGREE EXAMINATION"); same("B.F.A.", "B.F.A. DEGREE"); same("MBA", "M.B.A DEGREE"); same("B.Tech", "Bachelor of Technology");
  same("UG", "U.G. DEGREE EXAMINATION", "Undergraduate (U.G.)", "UG (FYUGP)", "FYUGP"); same("Certificate", "Certificate Course", "CERTIFICATE PROGRAMME");
  same("PG Diploma Fashion Designing", "P.G. DIPLOMA IN FASHION DESIGN"); same("B.A. (Hons.) History", "BA History Honours", "B.A. (H) History");
});
test("different courses stay apart", () => {
  const all = ["B.A.", "B.A. (Hons.)", "B.A. (Hons.) History", "B.A. (Programme)", "B.Sc", "B.Sc Nursing (Post Basic)", "B.Ed", "B.Ed. (Special Education)", "M.A.", "MA History", "MA Hindi", "B.E.", "B.Tech", "B.Tech Civil", "B.Tech 1st Year", "B.Tech Electrical", "B.Tech Electronics & Communication", "B.Tech Computer Science & IT", "Diploma", "Diploma in Dairy Technology", "PG Diploma", "UG", "LLB", "LLM", "MBA", "MCA", "BCA"];
  assert.equal(new Set(all.map(courseKey)).size, all.length, all.map((x) => `${x} → ${courseKey(x)}`).join("; "));
});
test("what is no course never becomes one", () => {
  const has = [{ id: "ba", name: "B.A." }, { id: "bsc", name: "B.Sc." }, { id: "ug", name: "UG (FYUGP)" }];
  for (const x of ["Chem", "Com", "Core-III", "Eco Core - I", "Eng", "G", "GE", "Hist", "Pol Sc", "SEC", "Sem-V", "PYQs", "Z", "Life Skills & P.D.", "First Semester", "Second Year", "DEGREE EXAMINATION", "CBCS 2022 onwards", "drive-download-20261121T060434Z-1-001"]) { assert.equal(isCourse(x), false, x); assert.equal(pickCourse(x, has), null, x); }
  assert.deepEqual(pickCourse("KK (Sem-2)", has, "History"), { id: "ba" }); assert.deepEqual(pickCourse("KK", has, "Chem (302)"), { id: "bsc" }); assert.deepEqual(pickCourse("UG", has), { id: "ug" });
  assert.deepEqual(pickCourse("DIPLOMA IN FASHION DESIGNING EXAMINATION", has), { make: "Diploma in Fashion Designing" }); assert.equal(courseName("B.Com."), "B.Com.");
});

test("SKMU's papers filed under no real course find it from their file's name or header", () => {
  const at = (o: Partial<Parameters<typeof skmuPlace>[0]>) => { const r = skmuPlace({ subject: "Hist", year: 2023, variant: "Semester 5", ...o }); return r && `${r.course} · ${r.subject} · ${r.variant}`; };
  assert.equal(at({ label: "PYQs/2023 KK (Sem-5)- History (502) Code-24 (b) Core- XII.pdf" }), "B.A. · History (CORE-12) · Semester 5");
  assert.equal(at({ subject: "2022 Bca (Sem-5)= Micro Processor (503) Dse-I", year: 2022, variant: "Main exam" }), "BCA · Microprocessor · Semester 5");
  assert.equal(at({ subject: "Hin (AEC – 1) Gr B", variant: "Semester 1", course: "UG(Sem-I)" }), "UG (FYUGP) · Hindi (AEC-1, Group B) · Semester 1");
  assert.equal(at({ subject: "Chemistry", year: 2022, variant: "Semester 3", course: "Sem-3", said: "Chem (302)", code: "Code-2 (b) Core-VI" }), "B.Sc. · Chemistry (CORE-6) · Semester 3");
  assert.equal(at({ subject: "KK", course: "Sem-V" }), null);
});

test("a school class keeps its number: Class 12 is never filed as Class 10", () => {
  assert.notEqual(courseKey("Class 12"), courseKey("Class 10"));
  assert.equal(courseKey("Class XII"), courseKey("Class 12")); assert.equal(courseKey("CLASS 10TH"), courseKey("Class 10"));
  assert.notEqual(courseKey("Class IX"), courseKey("Class 10")); assert.equal(courseKey("B.A. Semester 2"), courseKey("BA"));
});
