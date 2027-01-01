// The doodles are drawn by code: the server and the browser must draw the very same lines, and stay small. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { ink } from "../lib/doodle";
import * as doodles from "../lib/doodles";
import * as scenes from "../lib/scenes";

const css = readFileSync("components/doodle.css", "utf8") + readFileSync("components/scene.css", "utf8");
const STILL = ["school", "target", "uni", "govt"]; // the home page shows these four without motion
for (const [name, d] of Object.entries({ ...doodles, ...scenes })) test(`${name}: same lines every time, light, and it moves`, () => {
  const s = ink(d);
  assert.equal(ink([...d]), s);
  assert.doesNotMatch(s, /NaN|undefined|Infinity/);
  assert.ok(gzipSync(s).length < 6000, `${gzipSync(s).length} bytes`);
  if (!STILL.includes(name)) assert.match(css, new RegExp(`\\.dd-${name} `));
});
test("the offline page carries the same drawing (after changing `signal`, paste ink(signal) into public/offline.html)", () => {
  assert.ok(readFileSync("public/offline.html", "utf8").includes(ink(doodles.signal)));
});
