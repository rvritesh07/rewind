import { test } from "node:test";
import assert from "node:assert/strict";
import { oneSitting } from "../lib/paperSearch";

test("a paper in several languages is one card, English in front, with every language kept; other sittings stay apart", () => {
  const row = (id: string, variant: string, language: string, year = 2022) => ({ s: 0, p: { id, subject_id: "s", year, variant, language } as never as import("../lib/types").Paper });
  const out = oneSitting([row("a", "Shift 1", "Tamil"), row("b", "Shift 1", "Hindi + English"), row("c", "Shift 2", "Tamil"), row("d", "Shift 1", "English"), row("e", "Shift 1", "Tamil", 2021), row("f", "Shift 1", "Hindi")]);
  assert.deepEqual(out.map((x) => x.p.id), ["d", "c", "e"]);
  assert.deepEqual(out[0].p.langs!.map((l) => l.language), ["English", "Hindi + English", "Hindi", "Tamil"]);
  assert.equal(out[1].p.langs, undefined);
});
