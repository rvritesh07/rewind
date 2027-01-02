// The two places a mistake costs the most: getting into an account, and money. A real (in-memory) database; Razorpay and
// the mail service are stand-ins. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error in Node 22, but not in the type package this project has
import { DatabaseSync } from "node:sqlite";

Object.assign(process.env, { DATA_SYNC_KEY: "test", MAIL_FROM: "hi@x.test", BREVO_API_KEY: "x", RAZORPAY_KEY_ID: "rzp_live_x", RAZORPAY_KEY_SECRET: "s", RAZORPAY_WEBHOOK_SECRET: "w" });
const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE auth_keys (k TEXT PRIMARY KEY, v TEXT); INSERT INTO auth_keys VALUES ('session', '${"a".repeat(64)}');
  CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT, email_confirmed_at TEXT, full_name TEXT, avatar_url TEXT, google_sub TEXT, created_at TEXT, last_sign_in_at TEXT);
  CREATE TABLE auth_links (hash TEXT PRIMARY KEY, user_id TEXT, kind TEXT, expires_at TEXT); CREATE TABLE auth_rate (k TEXT, bucket TEXT, n INTEGER, PRIMARY KEY (k, bucket));
  CREATE TABLE announcement_log (announcement_id TEXT, user_id TEXT, sent_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (announcement_id, user_id))`);
const mails: { to: { email: string }[]; subject: string }[] = []; const bank: Record<string, object> = {}; const captured: string[] = [];
globalThis.fetch = (async (u: string | URL, init?: RequestInit) => {
  const url = String(u);
  if (url.includes("brevo.com")) { mails.push(JSON.parse(String(init!.body))); return Response.json({}); }
  if (url.includes("razorpay.com")) { const p = url.split("/v1")[1]; if (p.endsWith("/capture")) { captured.push(p); return Response.json({}); } return bank[p] ? Response.json(bank[p]) : Response.json({ error: {} }, { status: 404 }); }
  const { stmts } = JSON.parse(String(init?.body || "{}")) as { stmts: { sql: string; params?: string[] }[] };
  try { return Response.json({ results: stmts.map(({ sql, params = [] }) => db.prepare(sql).all(...params)) }); }
  catch (e) { return Response.json({ error: (e as Error).message }, { status: 500 }); }
}) as typeof fetch;

const post = async (action: string, body: object) => {
  const { POST } = await import("../app/api/auth/[action]/route");
  const r = await POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ action }) });
  return { status: r.status, j: (await r.json()) as { session?: { user: { id: string } }; error?: { message: string }; user?: { identities: unknown[] } } };
};
const code = () => /^(\d{6}) /.exec(mails.at(-1)!.subject)![1];
const email = "student@x.test", password = "correct horse";

test("sign up, confirm with the code, sign in; a wrong password, a wrong or used code and a second sign-up don't get in", async () => {
  assert.equal((await post("signup", { email, password })).status, 200);
  const first = code(); assert.equal((await post("verify", { email, code: first === "111111" ? "222222" : "111111", type: "signup" })).j.session, undefined);
  db.exec("UPDATE users SET email_confirmed_at = '2026-01-01'"); // as the code screen does (it then sends the welcome email)
  assert.ok((await post("signin", { email: ` ${email.toUpperCase()} `, password })).j.session); // typed with capitals and spaces
  assert.equal((await post("signin", { email, password: "wrong" })).j.error?.message, "Invalid login credentials");
  assert.equal((await post("signin", { email: "nobody@x.test", password })).j.error?.message, "Invalid login credentials"); // never says which part was wrong
  assert.equal((await post("verify", { email, code: first, type: "signup" })).status, 200); assert.equal((await post("verify", { email, code: first, type: "signup" })).j.session, undefined);
  db.exec("DELETE FROM auth_rate"); // (a minute later)
  const again = await post("signup", { email, password: "someone else's" }); assert.deepEqual(again.j.user?.identities, []); assert.ok((await post("signin", { email, password })).j.session);
});
test("twelve tries an hour at one account, then it waits", async () => {
  db.exec("DELETE FROM auth_rate"); let last = 0; for (let i = 0; i < 13; i++) last = (await post("signin", { email, password: `guess${i}` })).status;
  assert.equal(last, 429);
});
test("yesterday's unconfirmed sign-ups get one reminder, ever; today's and last week's none", async () => {
  const at = (h: number) => new Date(Date.now() - h * 3600_000).toISOString(); for (const [id, h] of [["u-day", 24], ["u-now", 2], ["u-old", 200]] as const) db.prepare("INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)").run(id, `${id}@x.test`, at(h));
  const { remindUnconfirmed } = await import("../lib/digest"); mails.length = 0;
  assert.equal(await remindUnconfirmed(), 1); assert.equal(await remindUnconfirmed(), 0); assert.deepEqual(mails.map((m) => m.to[0].email), ["u-day@x.test"]);
});

const pay = (n: string, o: object = {}, order: object = {}) => { bank[`/payments/pay_${n}`] = { id: `pay_${n}`, order_id: `order_${n}`, status: "captured", amount: 2900, currency: "INR", ...o }; bank[`/orders/order_${n}`] = { id: `order_${n}`, amount: 2900, notes: { user: "u-day", plan: "month" }, ...order }; };
const days = (until: number) => Math.round((until - Date.now()) / 86400_000);
test("a payment gives its days once, however often it's reported; a second one adds on; a refund takes its days back", async () => {
  const { settle, revoke } = await import("../lib/plus"); pay("one"); pay("two", { status: "authorized" }); mails.length = 0;
  assert.equal(days((await settle("order_one", "pay_one"))!.until), 30); assert.equal(days((await settle("order_one", "pay_one"))!.until), 30); assert.equal(mails.length, 1); // one receipt
  assert.equal(days((await settle("order_two", "pay_two"))!.until), 60); assert.equal(captured.length, 1); // authorized: taken, then counted
  Object.assign(bank["/payments/pay_two"], { amount_refunded: 1000 }); assert.equal(await revoke("pay_two", "refund"), null); // part of it back: Plus stays
  Object.assign(bank["/payments/pay_two"], { amount_refunded: 2900 }); assert.equal(days((await revoke("pay_two", "refund"))!.until), 30); assert.equal(await revoke("pay_two", "refund"), null);
});
test("no Plus for a failed payment, a smaller one, or one made for another order", async () => {
  const { settle } = await import("../lib/plus"); pay("bad", { status: "failed" }); pay("small", { amount: 100 }); pay("other", { order_id: "order_x" });
  for (const n of ["bad", "small", "other"]) assert.equal(await settle(`order_${n}`, `pay_${n}`), null, n);
});
test("Razorpay's message is believed only with its signature", async () => {
  const { POST } = await import("../app/api/plus/hook/route"); const { hmacHex } = await import("../lib/plusSign"); pay("hook", {}, { notes: { user: "u-now", plan: "month" } });
  const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_hook", order_id: "order_hook" } } } }), send = (sig: string) => POST(new Request("http://x", { method: "POST", headers: { "x-razorpay-signature": sig }, body: raw }));
  assert.equal((await send("0".repeat(64))).status, 401); assert.equal(db.prepare("SELECT COUNT(*) n FROM plus_pay WHERE user_id = 'u-now'").get().n, 0);
  assert.equal((await send(await hmacHex("w", raw))).status, 200); assert.equal(db.prepare("SELECT COUNT(*) n FROM plus_pay WHERE user_id = 'u-now'").get().n, 1);
});
