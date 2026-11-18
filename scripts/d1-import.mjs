// Turns a Supabase backup folder (scripts/backup.mjs) into SQL files for D1: one file per table, in batches, using
// upserts so running it again simply refreshes the copy. Checks nothing is lost: row counts are compared later.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
const src = process.argv[2] || "backup", out = process.argv[3] || "d1-load";
mkdirSync(out, { recursive: true });
// parents before children
const ORDER = ["categories", "bodies", "programs", "subjects", "papers", "exam_notes", "crawl_sources", "crawl_items", "paper_requests", "saved_papers", "admins", "search_log", "rate_hits"];
const q = (v) => v === null || v === undefined ? "NULL" : typeof v === "boolean" ? (v ? "1" : "0") : typeof v === "number" ? String(v)
  : typeof v === "object" ? `'${JSON.stringify(v).replace(/'/g, "''")}'` : `'${String(v).replace(/'/g, "''")}'`;
const PK = { saved_papers: ["user_id", "paper_id"], admins: ["user_id"], rate_hits: ["key", "bucket"] };
const counts = {}; let part = 0;
for (const t of ORDER) {
  const f = `${src}/tables/${t}.json`; if (!existsSync(f)) continue;
  const rows = JSON.parse(readFileSync(f, "utf8")); counts[t] = rows.length; if (!rows.length) continue;
  const cols = Object.keys(rows[0]);
  // D1 limits one statement to 100 KB, so big rows (retyped papers) go one per statement, small ones in batches
  let buf = [], size = 0;
  const flush = () => { if (!buf.length) return; writeFileSync(`${out}/${String(part++).padStart(4, "0")}-${t}.sql`, buf.join("\n") + "\n"); buf = []; size = 0; };
  for (const r of rows) {
    // insert, or update the row in place (never REPLACE: that deletes first and would cascade to child rows)
    const pk = PK[t] || ["id"]; const upd = cols.filter((c) => !pk.includes(c));
    const stmt = `INSERT INTO ${t} (${cols.join(",")}) VALUES (${cols.map((c) => q(r[c])).join(",")}) ON CONFLICT (${pk.join(",")}) DO ${upd.length ? `UPDATE SET ${upd.map((c) => `${c}=excluded.${c}`).join(",")}` : "NOTHING"};`;
    if (stmt.length > 95_000) console.warn(`${t} ${r.id || ""}: row is ${Math.round(stmt.length / 1024)} KB`);
    buf.push(stmt); size += stmt.length; if (size > 800_000) flush();
  }
  flush();
}
writeFileSync(`${out}/counts.json`, JSON.stringify(counts, null, 1)); console.log(counts);
