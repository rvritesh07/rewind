// Body logos and monograms (lib/bodyLogo). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { LOGO_NAMES, logoKey, monogram } from "../lib/bodyLogo";

test("every listed logo has its file, and is found by short or full name", () => {
  for (const [k] of LOGO_NAMES) assert.ok(existsSync(`public/logos/${k}.webp`), k);
  assert.equal(logoKey("CBSE", null), "cbse");
  assert.equal(logoKey(null, "Ranchi University"), "ru");
  assert.equal(logoKey("UP Board", "Uttar Pradesh Madhyamik Shiksha Parishad"), "upmsp");
  assert.equal(logoKey("Bihar Board", "Bihar School Examination Board"), "bseb");
  assert.equal(logoKey("JEE Main", "Joint Entrance Examination (Main)"), "nta");
  assert.equal(logoKey("UPSC", "Union Public Service Commission"), undefined);
});

test("monograms read like the body's own short name", () => {
  const m = (s: string) => monogram(s);
  assert.deepEqual(["UPSC", "JEE Main", "IISER IAT", "Kerala PSC", "WBJEEB", "Utkal University, Bhubaneswar", "Bhakta Kavi Narsinh Mehta University", "JKSSB"].map(m),
    ["UPSC", "JEE", "IISER", "KPSC", "WBJEEB", "UU", "BKN", "JKSSB"]);
});
