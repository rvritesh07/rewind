import { strict as a } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";

// These two guard a money decision, so they are checked as wiring rather than behaviour: the worker has no
// test harness here, and getting either wrong means a job that was meant to cost nothing starts billing.
const worker = readFileSync("workers/data/src/ai.ts", "utf8");
const place = readFileSync("lib/review/place.ts", "utf8");

test("a free run reaches Groq instead of stopping at Gemini", () => {
  // AI_FREE_ONLY used to return before the fallback, so Groq was never asked
  a.ok(!/if \(process\.env\.AI_FREE_ONLY\) return g;/.test(place), "the fallback must not be short-circuited");
  a.ok(/free: !!process\.env\.AI_FREE_ONLY/.test(place), "the flag must travel with the request");
});

test("a free run never falls through to a model that bills", () => {
  a.ok(/freeOnly \? MODELS\.filter\(\(x\) => x\.via === "groq"\)/.test(worker), "only Groq models on a free run");
  a.ok(/if \(a\.free\)/.test(worker) && /needs the paid model/.test(worker), "a picture-only paper waits rather than spending");
});
