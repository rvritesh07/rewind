import { strict as a } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";

// Why this test exists: the paper list is ~5.5 MB at 21,000 papers and grows with the catalog. It used to live in
// Next's data cache, which silently refuses anything over 2 MB — so once the catalog crossed that line it stopped
// being cached at all and every page view rebuilt it from D1. Nothing failed; the bill just climbed. It lives in R2
// now, and must stay there.
const src = readFileSync(new URL("../lib/paperIndex.ts", import.meta.url), "utf8");

test("the paper list is not kept in Next's data cache (2 MB ceiling)", () => {
  a.ok(!/unstable_cache/.test(src), "unstable_cache cannot hold the paper list — it is over 2 MB");
});

test("it is kept in R2, under one key that carries its own stamp", () => {
  a.ok(/r2Get\(/.test(src) && /r2Put\(/.test(src), "reads and writes the copy in R2");
  a.match(src, /stamp === stamp|j\?\.stamp === stamp/, "a copy from another catalog is rebuilt, not served");
});
