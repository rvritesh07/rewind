// The AI reviewer's rule book. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, type AiRead } from "../lib/review/decide";

const subjects = { p1: [{ id: "s1", name: "Mathematics" }, { id: "s2", name: "Physics" }], p2: [{ id: "s3", name: "Botany" }] } as Record<string, { id: string; name: string }[]>;
const ctx = { subjectsOf: (p: string) => subjects[p] || [], canCreateSubject: true, nowYear: 2026 };
const ai = (o: Partial<AiRead> = {}): AiRead => ({ isQuestionPaper: true, hasAnswers: false, year: 2019, programId: "p1", subject: "Mathematics", confidence: 0.9, note: "", ...o });

test("publishes when the paper agrees with the guess", () => {
  const d = decide({ program_id: "p1", subject_id: "s1", year: 2019 }, ai(), ctx);
  assert.equal(d.action, "publish");
  assert.deepEqual(d.action === "publish" && [d.program_id, d.subject_id, d.year], ["p1", "s1", 2019]);
});
test("fills a missing year and course from the paper", () => {
  const d = decide({ subject_name: "Maths" }, ai(), ctx);
  assert.equal(d.action, "publish"); assert.equal(d.action === "publish" && d.subject_id, "s1");
});
test("keeps it when the year disagrees", () => assert.equal(decide({ year: 2016 }, ai(), ctx).action, "keep"));
test("keeps it when the course disagrees", () => assert.equal(decide({ program_id: "p2" }, ai(), ctx).action, "keep"));
test("keeps it when the subject disagrees", () => assert.equal(decide({ program_id: "p1", subject_id: "s2" }, ai(), ctx).action, "keep"));
test("keeps it when the AI is unsure", () => assert.equal(decide({}, ai({ confidence: 0.5 }), ctx).action, "keep"));
test("rejects answer keys and non-papers", () => {
  assert.equal(decide({}, ai({ hasAnswers: true }), ctx).action, "reject");
  assert.equal(decide({}, ai({ isQuestionPaper: false }), ctx).action, "reject");
});
test("no course from the list stays with a person", () => assert.equal(decide({}, ai({ programId: null }), ctx).action, "keep"));
test("a new subject only where the source may add subjects", () => {
  assert.equal(decide({}, ai({ subject: "Statistics" }), ctx).action, "publish");
  assert.equal(decide({}, ai({ subject: "Statistics" }), { ...ctx, canCreateSubject: false }).action, "keep");
});
test("a look-alike with the same subject and year is the same paper", () => {
  assert.equal(decide({}, ai(), { ...ctx, like: { id: "x", subject: "Mathematics", year: 2019 } }).action, "skip");
  assert.equal(decide({}, ai(), { ...ctx, like: { id: "x", subject: "Physics", year: 2019 } }).action, "publish");
});
test("a year one apart is the printed one when the AI is sure", () => {
  const d = decide({ year: 2018 }, ai({ confidence: 0.95 }), ctx); assert.equal(d.action === "publish" && d.year, 2019);
  assert.equal(decide({ year: 2018 }, ai({ confidence: 0.8 }), ctx).action, "keep");
  assert.equal(decide({ year: 2016 }, ai({ confidence: 0.95 }), ctx).action, "keep");
});
test("the code in front of a file name is not part of the subject", () => {
  const d = decide({ subject_name: "3680-BSc-Mathematics" }, ai(), ctx); assert.equal(d.action === "publish" && d.subject_id, "s1");
  const n = decide({ subject_name: "6611-BBA–Statistics" }, ai({ subject: "STATISTICS" }), ctx); assert.equal(n.action === "publish" && n.subject_name, "Statistics");
});
test("a paper named only by its code: the printed code settles the subject", () => {
  const d = decide({ program_id: "p1", subject_name: "BPAE-144" }, ai({ subject: "SOCIAL POLICIES AND ADMINISTRATION", code: "BPAE 144" }), ctx);
  assert.equal(d.action, "publish"); assert.equal(d.action === "publish" && d.subject_name.startsWith("BPAE-144 "), true);
  assert.equal(decide({ program_id: "p1", subject_name: "BPAE-144" }, ai({ subject: "SOCIAL POLICIES", code: "BPAE-145" }), ctx).action, "keep");
  assert.equal(decide({ program_id: "p1", subject_name: "BPAE-144" }, ai({ subject: "SOCIAL POLICIES" }), ctx).action, "keep");
});
test("offers standard courses a university doesn't list yet, without doubling one it has", async () => {
  const { withStandard } = await import("../lib/review/decide");
  const list = withStandard([{ id: "p9", name: "B.Sc." }]);
  assert.ok(list.some((p) => p.id === "new:B.Com"));
  assert.ok(!list.some((p) => p.id === "new:B.Sc"));
  const d = decide({ subject_name: "Accounting" }, ai({ programId: "new:B.Com", subject: "Accounting" }), ctx);
  assert.equal(d.action === "publish" && d.program_id, "new:B.Com");
});
