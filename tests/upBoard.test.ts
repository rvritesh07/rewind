import { test } from "node:test";
import assert from "node:assert/strict";
import { SOURCES } from "../scripts/sources";
import { extractLinks } from "../lib/crawler/extract";
import { classify } from "../lib/crawler/classify";

test("UP Board papers: subject, year, paper and set from the site's names; practice and typed papers left out", () => {
  const filed = (cls: string, slugs: string[]) => {
    const d = SOURCES.find((x) => x.url.startsWith("https://www.upboardonline.com/") && x.default_program === cls)!;
    const src = { ...d, default_program_id: "p", program_rules: [], auto_create_subjects: true, adapter_state: { cfg: d.adapter_cfg } } as never;
    const { links } = extractLinks(`<body>${slugs.map((x) => `<a href="/papers/${x}.html">${x.toUpperCase()}</a>`).join("")}</body>`, d.url, src);
    return links.map((l) => { assert.ok(l.url.endsWith(".pdf")); const g = classify(l, "", src, [{ id: "p", body_id: "b", name: cls }], []); assert.ok(g.confident); return [g.subject_name, g.year, g.variant, g.language || d.default_language].join(" | "); });
  };
  assert.deepEqual(filed("Class 10", ["up-board-class-10-hindi-801-fa-2026", "up-board-class-10-home-science-823-ce-2025", "up-board-class-10-urdu-804-2023", "up-board-class-10-english-b-615-hi-2018", "up-board-class-10-chitrakala-830-4-2024",
    "up-board-class-10-model-paper-hindi-901-2026", "up-board-class-10-pb-hindi-901-040225-2025", "up-board-class-10-half-yearly-science-set-c-2026", "up-board-class-10-hindi-141124-2024", "up-board-class-9-hindi-2024"]),
  ["Hindi | 2026 | Main exam · Set 801 FA | Hindi", "Home Science | 2025 | Main exam · Set 823 CE | Hindi + English", "Urdu | 2023 | Main exam | Urdu", "English | 2018 | Main exam · English B, Paper II · Set 615 HI | English", "Drawing (Chitrakala) | 2024 | Main exam · Set 830 IV | Hindi + English"]);
  assert.deepEqual(filed("Class 12", ["up-board-class-12-physics-346-js-2025", "up-board-class-12-physics-1-372-ik-2015", "up-board-class-12-physics-373-2-fs-2018", "up-board-class-12-geography-322-cj-2026", "up-board-class-12-hindi-general-304-at-2018", "up-board-class-12-accountancy-330-2023",
    "up-board-class-12-ut1-chemistry-011022-2023", "up-board-class-12-arts-8002-2015"]),
  ["Physics | 2025 | Main exam · Set 346 JS | Hindi + English", "Physics | 2015 | Main exam · Paper I · Set 372 IK | Hindi + English", "Physics | 2018 | Main exam · Paper II · Set 373 FS | Hindi + English", "Geography | 2026 | Main exam · Set 322 CJ | Hindi + English",
    "General Hindi | 2018 | Main exam · Paper I · Set 304 AT | Hindi", "Logic (Tarkshastra) | 2023 | Main exam | Hindi + English"]);
});
