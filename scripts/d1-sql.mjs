// Shared by d1-import.mjs and d1-repair.mjs: how a Supabase row becomes a D1 upsert.
export const ORDER = ["categories", "bodies", "programs", "subjects", "papers", "exam_notes", "crawl_sources", "crawl_items", "paper_requests", "saved_papers", "admins", "search_log", "rate_hits"]; // parents before children
export const PK = { saved_papers: ["user_id", "paper_id"], admins: ["user_id"], rate_hits: ["key", "bucket"] };
// tables whose home is now D1 (written there directly): never copied from Supabase, never "repaired" from it
export const D1_HOME = new Set(["saved_papers", "paper_requests", "categories", "bodies", "programs", "subjects", "papers", "exam_notes", "crawl_sources", "crawl_items", "search_log"]); // everything but admins (sign-in side)
export const pkOf = (t) => PK[t] || ["id"];
export const q = (v) => v === null || v === undefined ? "NULL" : typeof v === "boolean" ? (v ? "1" : "0") : typeof v === "number" ? String(v)
  : typeof v === "object" ? `'${JSON.stringify(v).replace(/'/g, "''")}'` : `'${String(v).replace(/'/g, "''")}'`;
/** insert, or update the row in place (never REPLACE: that deletes first and would cascade to child rows) */
export function upsert(t, r) {
  const cols = Object.keys(r), pk = pkOf(t), upd = cols.filter((c) => !pk.includes(c));
  return `INSERT INTO ${t} (${cols.join(",")}) VALUES (${cols.map((c) => q(r[c])).join(",")}) ON CONFLICT (${pk.join(",")}) DO ${upd.length ? `UPDATE SET ${upd.map((c) => `${c}=excluded.${c}`).join(",")}` : "NOTHING"};`;
}
