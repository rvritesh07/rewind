// The query builder behind every database call (lib/d1db): values are always bound, never pasted into the SQL, and a
// column or select list that isn't a plain name is refused. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { d1Client } from "../lib/d1db";

let ran: { sql: string; params?: unknown[] }[] = [];
const db = d1Client(async (stmts) => { ran.push(...stmts); return stmts.map(() => []); });

test("values are bound, not written into the SQL", async () => {
  ran = [];
  await db.from("papers").select("id,year").eq("subject_id", "x' OR 1=1 --").in("year", [2023, 2024]).order("content->quality->>score", { ascending: false }).limit(5);
  assert.equal(ran[0].sql, "SELECT id, year FROM papers WHERE (subject_id = ?) AND year IN (?,?) ORDER BY json_extract(content, '$.quality.score') DESC NULLS FIRST LIMIT 5");
  assert.deepEqual(ran[0].params, ["x' OR 1=1 --", 2023, 2024]);
});
test("a column, select list or table that isn't a plain name is refused before anything runs", async () => {
  ran = [];
  // refused = it throws while being built, or comes back with an error
  const refused = async (f: () => PromiseLike<{ error: unknown }>) => { try { return !!(await f()).error; } catch { return true; } };
  for (const f of [() => db.from("papers").select("id").eq("id; DROP TABLE papers", 1), () => db.from("papers").select("id, (SELECT password_hash FROM users)"),
    () => db.from("papers").select("id").order("id DESC; DELETE FROM papers"), () => db.from("papers").update({ "year = 1, published": 1 }).eq("id", "x")])
    assert.ok(await refused(f), f.toString());
  assert.throws(() => db.from("papers p; DROP TABLE x"));
  assert.equal(ran.length, 0);
});
