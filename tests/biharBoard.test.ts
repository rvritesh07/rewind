import { test } from "node:test";
import assert from "node:assert/strict";
import { SOURCES } from "../scripts/sources";
import { BIHAR, BIHAR_CLASSES } from "../scripts/biharBoard";
import { classify } from "../lib/crawler/classify";

test("every Bihar Board paper is filed under the class, subject, exam, year and language in the checked list, and none twice", () => {
  const d = SOURCES.find((x) => x.url === "https://www.bsebstudy.com/")!;
  const src = { ...d, program_rules: d.programs!.map((p) => ({ match: p.match, program_id: p.name })), default_program_id: null, auto_create_subjects: true } as never;
  const seen = new Set<string>();
  for (const [i, [url, link_text]] of BIHAR.entries()) {
    const g = classify({ url, link_text, row_text: "", heading: "" }, "", src, BIHAR_CLASSES.map((name) => ({ id: name, body_id: "b", name })), []); const got = [g.program_id, g.subject_name, g.variant, g.year, g.language].join(" | ");
    assert.equal(got, BIHAR[i][1]); assert.ok(g.confident, g.reason); assert.ok(!seen.has(got), got); seen.add(got);
  }
});
