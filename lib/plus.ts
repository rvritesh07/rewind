import "server-only";
import { d1All, d1Batch, withTable } from "./d1";
import { macOf } from "./auth";
import { PLANS, type PlanId } from "./site";
import { same } from "./plusSign";
export { hmacHex, same } from "./plusSign";

// Rewind Plus: a one-time payment through Razorpay switches off the daily limits until a date. One row per student in
// `plus` (read by its key, cached a minute); every payment is kept once in `plus_pay`, so a payment reported twice (the
// browser and Razorpay's webhook) only ever counts once. Keys come from Cloudflare secrets, never from the code.
const make = () => d1Batch([
  { sql: "CREATE TABLE IF NOT EXISTS plus (user_id TEXT PRIMARY KEY, until TEXT NOT NULL, plan TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP)" },
  { sql: "CREATE TABLE IF NOT EXISTS plus_pay (pay_id TEXT PRIMARY KEY, order_id TEXT, user_id TEXT NOT NULL, plan TEXT, amount INTEGER, test INTEGER, at TEXT DEFAULT CURRENT_TIMESTAMP)" },
]);

export const planOf = (id: unknown) => PLANS.find((p) => p.id === id);
const keyId = () => (process.env.RAZORPAY_KEY_ID || "").trim();
export const rzpReady = () => !!(keyId() && process.env.RAZORPAY_KEY_SECRET);
export const rzpTest = () => keyId().startsWith("rzp_test_");
export const rzpKeyId = keyId;

/** A call to Razorpay's API with the account's keys. */
export async function rzp<T>(path: string, body?: unknown): Promise<T> {
  const auth = Buffer.from(`${keyId()}:${(process.env.RAZORPAY_KEY_SECRET || "").trim()}`).toString("base64");
  const r = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: body ? "POST" : "GET", cache: "no-store", signal: AbortSignal.timeout(15000),
    headers: { authorization: `Basic ${auth}`, ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!r.ok) throw new Error(`razorpay ${r.status}: ${j.error?.description || "failed"}`);
  return j;
}

// ---- who has Plus
const seen = new Map<string, { at: number; until: number; plan: string | null }>();
/** A student's Plus: end (ms since epoch, 0 if none) and the plan last bought. One read by key, remembered for a minute. */
export async function plusOf(uid: string): Promise<{ until: number; plan: string | null }> {
  const c = seen.get(uid); if (c && Date.now() - c.at < 60_000) return c;
  let until = 0, plan: string | null = null;
  try { const r = await withTable(() => d1All<{ until: string; plan: string | null }>("SELECT until, plan FROM plus WHERE user_id = ?", [uid]), make); until = r[0] ? Date.parse(r[0].until) || 0 : 0; plan = r[0]?.plan ?? null; }
  catch (e) { console.error("plus", (e as Error).message); }
  seen.set(uid, { at: Date.now(), until, plan }); return { until, plan };
}
export const plusUntil = async (uid: string) => (await plusOf(uid)).until;
/** Everyone on Plus right now (for the leaderboard's badge; the page is cached for 30 minutes). */
export async function plusNow(): Promise<Set<string>> {
  try { return new Set((await d1All<{ user_id: string }>("SELECT user_id FROM plus WHERE until > ?", [new Date().toISOString()])).map((r) => r.user_id)); }
  catch { return new Set(); }
}
export const isPlus = async (uid: string) => (await plusUntil(uid)) > Date.now();

/** Records a paid payment once and moves the student's Plus end forward by the plan's days. Returns the new end. */
export async function grantPlus(p: { uid: string; plan: PlanId; payId: string; orderId: string; amount: number }): Promise<number> {
  const plan = planOf(p.plan); if (!plan) throw new Error("unknown plan");
  return withTable(async () => {
    const [ins] = await d1Batch([{ sql: "INSERT INTO plus_pay (pay_id, order_id, user_id, plan, amount, test) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING pay_id", params: [p.payId, p.orderId, p.uid, p.plan, p.amount, rzpTest() ? 1 : 0] }]);
    if (ins.length) {
      const cur = await plusUntil(p.uid); seen.delete(p.uid);
      const until = new Date(Math.max(cur, Date.now()) + plan.days * 86400_000).toISOString();
      await d1Batch([{ sql: "INSERT INTO plus (user_id, until, plan) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET until = excluded.until, plan = excluded.plan, at = CURRENT_TIMESTAMP", params: [p.uid, until, p.plan] }]);
    }
    seen.delete(p.uid); return plusUntil(p.uid);
  }, make);
}

/** Checks a payment with Razorpay itself (never trusting the browser): paid, the right amount, for this order. */
export async function settle(orderId: string, payId: string): Promise<{ uid: string; until: number } | null> {
  type Pay = { id: string; order_id: string; status: string; amount: number; currency: string };
  type Order = { id: string; amount: number; notes?: { user?: string; plan?: string } };
  const [pay, order] = await Promise.all([rzp<Pay>(`/payments/${encodeURIComponent(payId)}`), rzp<Order>(`/orders/${encodeURIComponent(orderId)}`)]);
  const plan = planOf(order.notes?.plan), uid = order.notes?.user || "";
  if (!plan || !uid || pay.order_id !== order.id || pay.amount !== order.amount || order.amount !== plan.price * 100) return null;
  if (pay.status === "authorized") await rzp(`/payments/${encodeURIComponent(payId)}/capture`, { amount: pay.amount, currency: pay.currency });
  else if (pay.status !== "captured") return null;
  return { uid, until: await grantPlus({ uid, plan: plan.id, payId, orderId, amount: pay.amount }) };
}

// ---- a small signed cookie, so downloads (plain links, no sign-in header) know about Plus without a database read
export const PLUS_COOKIE = "rw_p";
export async function plusCookie(uid: string, until: number) {
  const v = `${uid}.${until}`;
  const age = Math.max(0, Math.floor((until - Date.now()) / 1000));
  return `${PLUS_COOKIE}=${v}.${await macOf(`plus:${v}`)}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
}
export async function plusFromCookie(req: Request): Promise<boolean> {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)rw_p=([0-9a-f-]{36})\.(\d{10,15})\.([A-Za-z0-9_-]{20,})/i);
  if (!m || Number(m[2]) < Date.now()) return false;
  try { return same(m[3], await macOf(`plus:${m[1]}.${m[2]}`)); } catch { return false; }
}
