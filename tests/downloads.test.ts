// Free downloads belong to the account, not the browser, and a link opens nothing without its ticket. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error in Node 22, but not in the type package this project has
import { DatabaseSync } from "node:sqlite";

process.env.DATA_SYNC_KEY = "test"; process.env.NEXT_PUBLIC_REWARDS = "on";
const db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE auth_keys (k TEXT PRIMARY KEY, v TEXT); INSERT INTO auth_keys VALUES ('session', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')");
globalThis.fetch = (async (_u: string | URL, init?: RequestInit) => {
  const { stmts } = JSON.parse(String(init?.body || "{}")) as { stmts: { sql: string; params?: string[] }[] };
  try { return Response.json({ results: stmts.map(({ sql, params = [] }) => db.prepare(sql).all(...params)) }); }
  catch (e) { return Response.json({ error: (e as Error).message }, { status: 500 }); }
}) as typeof fetch;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const token = async (n: number) => (await (await import("../lib/auth")).sign({ id: id(n), email: `s${n}@x.in`, email_confirmed_at: "2026", full_name: null, avatar_url: null, password_hash: null })).token;
const ask = async (paper: number, tok?: string, cookie = "", ad?: boolean) => {
  const { POST } = await import("../app/api/pass/route");
  const r = await POST(new Request("http://x/api/pass", { method: "POST", headers: { cookie, ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify({ kind: "dl", paper: id(paper), ad }) }));
  return { status: r.status, ...(await r.json()) as { ok?: boolean; t?: string } };
};

test("the count follows the account across browsers, and two accounts on one browser each get their own", async () => {
  const a = await token(901), b = await token(902);
  const { FREE } = await import("../lib/passRule");
  for (let i = 1; i <= FREE.dl; i++) assert.equal((await ask(i, a, `rw_v=browser-${i}-aaaaaaaaaaaaaaa`)).ok, true); // a fresh browser each time
  const over = await ask(50, a); assert.equal(over.ok, false); assert.equal(over.t, undefined);
  assert.equal((await ask(50, a, "", true)).ok, false); // "I watched an ad", while there are none
  assert.equal((await ask(1, a)).ok, true); // already theirs
  assert.equal((await ask(50, b)).ok, true);
});
test("no account, no download", async () => { const r = await ask(1); assert.equal(r.status, 401); assert.equal(r.t, undefined); });
test("another account's Plus cookie on the same browser doesn't lift the limit", async () => {
  const { plusCookie, plusFromCookie } = await import("../lib/plus");
  const c = (await plusCookie(id(901), Date.now() + 86400_000)).split(";")[0], req = new Request("http://x", { headers: { cookie: c } });
  assert.equal(await plusFromCookie(req, id(901)), true); assert.equal(await plusFromCookie(req, id(902)), false);
});
test("a ticket opens its own paper only, and runs out", async () => {
  const { ticketFor, ticketOk } = await import("../lib/passes"); const t = await ticketFor(id(1));
  assert.equal(await ticketOk(id(1), t), true); assert.equal(await ticketOk(id(2), t), false);
  assert.equal(await ticketOk(id(1), t.replace(/^\d+/, (e) => String(Number(e) + 1e9))), false); // a longer life written in by hand
  assert.equal(await ticketOk(id(1), await ticketFor(id(1), Date.now() - 6 * 60_000)), false); assert.equal(await ticketOk(id(1), "x"), false);
});
