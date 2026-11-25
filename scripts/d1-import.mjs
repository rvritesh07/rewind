// Turns a Supabase backup folder (scripts/backup.mjs) into SQL files for D1: one file per table, in batches, using
// upserts so running it again simply refreshes the copy. Checks nothing is lost: row counts are compared later.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { D1_HOME, ORDER, upsert } from "./d1-sql.mjs";
const src = process.argv[2] || "backup", out = process.argv[3] || "d1-load";
mkdirSync(out, { recursive: true });
const counts = {}; let part = 0;
for (const t of ORDER) {
  if (t === "rate_hits" || D1_HOME.has(t)) continue; // counters are Supabase-only; D1-home tables are written on D1 itself
  const f = `${src}/tables/${t}.json`; if (!existsSync(f)) continue;
  const rows = JSON.parse(readFileSync(f, "utf8")); counts[t] = rows.length; if (!rows.length) continue;
  // D1 limits one statement to 100 KB, so big rows (retyped papers) go one per statement, small ones in batches
  let buf = [], size = 0;
  const flush = () => { if (!buf.length) return; writeFileSync(`${out}/${String(part++).padStart(4, "0")}-${t}.sql`, buf.join("\n") + "\n"); buf = []; size = 0; };
  for (const r of rows) {
    const stmt = upsert(t, r);
    if (stmt.length > 95_000) console.warn(`${t} ${r.id || ""}: row is ${Math.round(stmt.length / 1024)} KB`);
    buf.push(stmt); size += stmt.length; if (size > 800_000) flush();
  }
  flush();
}
writeFileSync(`${out}/counts.json`, JSON.stringify(counts, null, 1)); console.log(counts);
