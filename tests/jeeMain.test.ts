import { test } from "node:test";
import assert from "node:assert/strict";
import { SOURCES } from "../scripts/sources";
import { JEE_MAIN } from "../scripts/jeeMain";
import { listDiscover } from "../lib/crawler/adapters";
import { classify } from "../lib/crawler/classify";

test("every JEE Main paper is filed under the exam, session, year and language in the checked list, and none twice", async () => {
  const d = SOURCES.find((x) => x.url === "https://nta.ac.in/Downloads")!;
  const src = { ...d, program_rules: [{ match: ".", program_id: "p" }], default_program_id: "p", default_variant: "Main exam", default_language: "English", auto_create_subjects: true, adapter_state: { cfg: d.adapter_cfg } } as never;
  // the three subjects JEE Main already has; the fourth (one paper for both courses) is made by the crawler
  const subjects = ["B.E./B.Tech.", "B.Arch.", "B.Planning"].map((name) => ({ id: name, program_id: "p", name, code: null }));
  const { links, state } = await listDiscover(src); const seen = new Set<string>();
  assert.equal(links.length, JEE_MAIN.length); assert.deepEqual(state, { cfg: { split: "never" } });
  for (const [i, l] of links.entries()) {
    const g = classify(l, "", src, [{ id: "p", body_id: "b", name: "JEE Main" }], subjects); const got = [g.subject_id || g.subject_name, g.variant, g.year, g.language].join(" | ");
    assert.equal(got, JEE_MAIN[i][1]); assert.ok(g.confident, g.reason); assert.ok(!seen.has(got), got); seen.add(got);
  }
});
