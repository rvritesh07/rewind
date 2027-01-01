// The paper page's repeated questions (lib/repeatPick), from the finished list in the subject's file. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { pickRepeats } from "../lib/repeatPick";
import type { Shard } from "../lib/questions";

const shard = (years: number[], again?: Shard["again"]): Shard => ({ v: 1, subject: "s", built: "", e: "", rep: [], q: [], again, papers: years.map((y, k) => [`p${k}`, y, "Main exam"]) });

test("this paper's own repeats come first and jump down its page; the others open at the question, newest paper", () => {
  const s = shard([2024, 2023, 2022], [{ t: "A?", at: [[0, "0-1", "2"], [1, "0-2", "3"], [2, "0-3", "4"]] }, { t: "B?", h: "बी?", at: [[1, "", "1"], [2, "0-9", "9"]] }, { t: "C?", at: [[0, "0-4", "5"], [2, "0-5", "6"]] }]);
  const r = pickRepeats(s, "p1", true);
  assert.deepEqual(r.items, [{ t: "A?", href: "/paper/p1#q0-2", years: [2022, 2023, 2024] }, { t: "बी?", href: "/paper/p1", years: [2022, 2023] }, { t: "C?", href: "/paper/p0#q0-4", years: [2022, 2024] }]);
  assert.deepEqual(r.years, [2022, 2023, 2024]);
});

test("nothing repeated, one year, an older file or no file: says there's too little", () => {
  assert.deepEqual(pickRepeats(shard([2024, 2026], []), "p0"), { kind: "few", years: [2024, 2026], items: [] });
  assert.equal(pickRepeats(shard([2026], []), "p0").kind, "few");
  assert.equal(pickRepeats(shard([2024, 2026]), "p0").kind, "few");
  assert.equal(pickRepeats(null, "p0").kind, "few");
});
