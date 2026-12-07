// Confirming an account someone else may have signed up with: their password must not survive. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";

const user = { id: "11111111-1111-1111-1111-111111111111", email: "owner@example.com", password_hash: "$2a$10$stranger", email_confirmed_at: null, full_name: null, avatar_url: null, google_sub: null, created_at: "2026-01-01" };
let sent: string[] = [];
process.env.DATA_SYNC_KEY = "test";
globalThis.fetch = (async (_u: string | URL, init?: RequestInit) => {
  const { stmts } = JSON.parse(String(init?.body || "{}")) as { stmts: { sql: string }[] };
  const results = stmts.map(({ sql }) => {
    sent.push(sql);
    if (/FROM users WHERE/.test(sql)) return [user];
    if (/INSERT INTO auth_rate/.test(sql)) return [{ n: 1 }];
    if (/DELETE FROM auth_links WHERE hash/.test(sql)) return [{ expires_at: "2999-01-01T00:00:00Z" }];
    if (/FROM auth_keys/.test(sql)) return [{ v: "a".repeat(64) }];
    return [];
  });
  return Response.json({ results });
}) as typeof fetch;

const confirmWith = async (type: string) => {
  sent = [];
  const { POST } = await import("../app/api/auth/[action]/route");
  await POST(new Request("http://x/api/auth/verify", { method: "POST", body: JSON.stringify({ email: user.email, code: "123456", type }) }), { params: Promise.resolve({ action: "verify" }) });
  return sent.find((s) => /UPDATE users SET email_confirmed_at/.test(s)) || "";
};

test("a sign-in code confirms the account and drops a password set by whoever signed up", async () => {
  assert.match(await confirmWith("magic"), /password_hash = NULL/);
});
test("the sign-up's own code keeps the password just chosen", async () => {
  const sql = await confirmWith("signup");
  assert.ok(sql && !/password_hash/.test(sql), sql);
});
test("after a password change an old session can't be renewed", async () => {
  const { sign } = await import("../lib/auth");
  const { POST } = await import("../app/api/auth/[action]/route");
  const refresh = (token: string) => POST(new Request("http://x/api/auth/refresh", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: "{}" }), { params: Promise.resolve({ action: "refresh" }) });
  const u = { ...user, email_confirmed_at: "2026-01-01", password_hash: "$2a$10$old" }; Object.assign(user, u);
  const { token } = await sign(u);
  assert.equal((await refresh(token)).status, 200);
  user.password_hash = "$2a$10$new";
  assert.equal((await refresh(token)).status, 401);
});
