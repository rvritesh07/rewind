// The browser's database route: a filter is called by name on the query, so a "delete" filter must not turn a public
// read into a delete (it did until December 2026). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/db/route";

const ask = (filters: unknown[]) => POST(new Request("http://x/api/db", { method: "POST", body: JSON.stringify({ table: "categories", action: "select", filters }) }));

test("a filter that is not a comparison is refused before anything runs", async () => {
  for (const op of ["delete", "update", "insert", "upsert", "or", "then"]) {
    const r = await ask([{ op, col: "name", val: 1 }]);
    assert.equal(r.status, 400, op);
    assert.equal((await r.json()).error.message, "Bad filter");
  }
});
