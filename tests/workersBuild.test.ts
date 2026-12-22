import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";

// `npm run typecheck` leaves workers/ out, so a syntax slip there only showed up as a failed deploy nobody saw
// (Dec 2026: a comment swallowed half a line and the daily notification never went live).
test("the data service's files have no syntax errors", () => {
  const dir = new URL("../workers/data/src/", import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts"))) {
    const { diagnostics } = ts.transpileModule(readFileSync(new URL(f, dir), "utf8"), { fileName: f, reportDiagnostics: true });
    assert.deepEqual((diagnostics || []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, " ")), [], f);
  }
});
