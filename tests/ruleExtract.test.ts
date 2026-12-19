import { strict as a } from "node:assert";
import test from "node:test";
import { classify } from "../lib/crawler/classify";
import type { Source } from "../lib/crawler/types";

// The whole bulk-filing idea rests on one thing: a university writes the course and subject into its own link text,
// so a single rule can file thousands of papers. These are real link texts from Mahatma Gandhi University, Kottayam,
// whose 7,486 papers sit in the Inbox. If "$1" extraction works on them, one rule clears a column of the backlog.
const BSC = "11111111-1111-1111-1111-111111111111";
const src = {
  id: "s", name: "MG", url: "https://x", body_id: "b", default_program_id: null,
  link_pattern: "", follow_pattern: null, exclude_pattern: null, max_pages: 1,
  program_rules: [{ match: "^\\d+-BSc-", program_id: BSC }],
  subject_rules: [{ match: "^\\d+-BSc-(.+)$", subject: "$1" }],
  variant_rules: [], default_variant: "Main exam", default_language: "English",
  auto_create_subjects: true, min_year: 1990,
} as unknown as Source;
const programs = [{ id: BSC, body_id: "b", name: "B.Sc" }] as never;
const link = (t: string) => ({ url: `https://x/${t}.pdf`, link_text: t, row_text: t, heading: "CBCSS-Previous Question Papers" });

test("one rule pulls the course and subject out of the university's own link text", () => {
  const g = classify(link("3696-BSc-Anatomy and Applied Botany"), "2023", src, programs, [] as never, 2026);
  a.equal(g.program_id, BSC, "course comes from the program rule");
  a.equal(g.subject_name, "Anatomy and Applied Botany", "subject comes from $1");
});

test("it leaves alone the papers it was not written for", () => {
  const g = classify(link("3711-BA-Quantitative Economics"), "2023", src, programs, [] as never, 2026);
  a.notEqual(g.subject_name, "Quantitative Economics", "a BSc rule must not claim a BA paper");
});

// The hazard the preview exists to catch. When no subject rule matches, classify falls back to the whole link text,
// so bulk-filing with auto_create_subjects on would invent a subject called "5804-Internal". previewRules counts
// these apart (wouldInventSubject) instead of promising they would file cleanly.
test("an unmatched link falls back to its raw text, which must never be filed blind", () => {
  const g = classify(link("5804-Internal"), "2023", src, programs, [] as never, 2026);
  a.equal(g.subject_name, "5804-Internal", "the fallback keeps the paper code in the name");
  a.match(g.subject_name!, /\d/, "a digit is what marks it as unparsed — previewRules flags on exactly this");
});
