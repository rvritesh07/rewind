// Rewrites the built scripts for phones from 2020 on (Chrome 80): Next does this for the site's own code but not
// for packages, so the PDF reader's `static { … }` stopped older Android and OPPO browsers ("Unexpected token '{'").
// Runs after the build, on the folder that is published. node scripts/old-browsers.mjs <folder or file…>
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { transform } from "esbuild";

const js = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => js(join(p, f))) : p.endsWith(".js") ? [p] : []);
let changed = 0; const files = process.argv.slice(2).flatMap(js);
await Promise.all(files.map(async (f) => {
  const was = readFileSync(f, "utf8");
  // the same file with today's syntax kept: only files that really hold something newer are rewritten
  const opt = { minify: true, legalComments: "inline", logLevel: "error" };
  const [now, old] = await Promise.all([transform(was, { ...opt, target: "esnext" }), transform(was, { ...opt, target: "chrome80" })]);
  if (now.code !== old.code) { writeFileSync(f, old.code); changed++; }
}));
console.log(`old browsers: ${changed} of ${files.length} scripts rewritten`);
