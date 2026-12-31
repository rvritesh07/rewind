import "server-only";
import { d1All, d1Batch } from "./d1";
import { macOf } from "./auth";
import { PLANS, type PlanId } from "./site";
import { same } from "./plusSign";
import { plusEnd, plusMail, type PlusRow } from "./plusRule";
import { mailUser, once } from "./mail";
import { plusBack, plusEnded, plusEnding, plusFailed, plusLastDay, plusMore, plusOn, plusRefund } from "./emailTemplates";
export { hmacHex, same } from "./plusSign";

// Rewind Plus: a one-time payment through Razorpay switches off the daily limits until a date. Every payment is kept
// once in `plus_pay` (a payment reported twice — the browser and Razorpay's webhook — only counts once); a refund or a
// lost dispute marks it. `plus` holds each student's end date worked out from the payments that still stand (read by
// its key, cached a minute). Test-mode payments never count once the live keys are in. Keys come from Cloudflare secrets.
const make = async () => {
  await d1Batch([
    { sql: "CREATE TABLE IF NOT EXISTS plus (user_id TEXT PRIMARY KEY, until TEXT NOT NULL, plan TEXT, test INTEGER, at TEXT DEFAULT CURRENT_TIMESTAMP)" },
    { sql: "CREATE TABLE IF NOT EXISTS plus_pay (pay_id TEXT PRIMARY KEY, order_id TEXT, user_id TEXT NOT NULL, plan TEXT, amount INTEGER, test INTEGER, refunded INTEGER DEFAULT 0, at TEXT DEFAULT CURRENT_TIMESTAMP)" },
  ]);
  // tables made before refunds were tracked get the new columns (each runs alone: one that already exists just fails)
  for (const sql of ["ALTER TABLE plus ADD COLUMN test INTEGER", "ALTER TABLE plus ADD COLUMN warned TEXT", "ALTER TABLE plus ADD COLUMN ended_mail TEXT", "ALTER TABLE plus_pay ADD COLUMN refunded INTEGER DEFAULT 0", "CREATE INDEX IF NOT EXISTS plus_pay_user ON plus_pay (user_id)"])
    await d1Batch([{ sql }]).catch(() => {});
};
/** Runs fn; if the tables or the new columns aren't there yet, makes them and runs it again. */
async function withPlus<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); }
  catch (e) { if (!/no such (table|column)/i.test(String((e as Error)?.message))) throw e; await make(); return fn(); }
}
const mode = () => (rzpTest() ? 1 : 0);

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
  try { const r = await withPlus(() => d1All<{ until: string; plan: string | null }>("SELECT until, plan FROM plus WHERE user_id = ? AND COALESCE(test, 1) = ?", [uid, mode()])); until = r[0] ? Date.parse(r[0].until) || 0 : 0; plan = r[0]?.plan ?? null; }
  catch (e) { console.error("plus", (e as Error).message); }
  seen.set(uid, { at: Date.now(), until, plan }); return { until, plan };
}
export const plusUntil = async (uid: string) => (await plusOf(uid)).until;
/** Everyone on Plus right now (for the leaderboard's badge; the page is cached for 30 minutes). */
export async function plusNow(): Promise<Set<string>> {
  try { return new Set((await d1All<{ user_id: string }>("SELECT user_id FROM plus WHERE until > ? AND COALESCE(test, 1) = ?", [new Date().toISOString(), mode()])).map((r) => r.user_id)); }
  catch { return new Set(); }
}
export const isPlus = async (uid: string) => (await plusUntil(uid)) > Date.now();

/** Works a student's end date out again from their payments that still stand, and saves it. Returns it. */
async function recompute(uid: string): Promise<number> {
  const rows = await withPlus(() => d1All<{ at: string; plan: string }>("SELECT at, plan FROM plus_pay WHERE user_id = ? AND COALESCE(refunded, 0) = 0 AND test = ? ORDER BY at", [uid, mode()]));
  const until = plusEnd(rows.flatMap((r) => { const p = planOf(r.plan); return p ? [{ at: r.at, days: p.days }] : []; }));
  const plan = rows.length ? rows[rows.length - 1].plan : null;
  await d1Batch([{ sql: "INSERT INTO plus (user_id, until, plan, test) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET until = excluded.until, plan = excluded.plan, test = excluded.test, at = CURRENT_TIMESTAMP", params: [uid, new Date(until).toISOString(), plan, mode()] }]);
  seen.delete(uid); return until;
}

/** Records a paid payment once and works the student's Plus out again. Returns the new end. */
export async function grantPlus(p: { uid: string; plan: PlanId; payId: string; orderId: string; amount: number }): Promise<number> {
  if (!planOf(p.plan)) throw new Error("unknown plan");
  const [ins] = await withPlus(() => d1Batch([{ sql: "INSERT INTO plus_pay (pay_id, order_id, user_id, plan, amount, test) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING pay_id", params: [p.payId, p.orderId, p.uid, p.plan, p.amount, mode()] }]));
  const until = await recompute(p.uid);
  // the receipt, once per payment (the browser and the webhook both report it; only the first one inserts)
  if (ins.length) {
    const before = await d1All("SELECT 1 FROM plus_pay WHERE user_id = ? AND test = ? AND pay_id <> ? LIMIT 1", [p.uid, mode(), p.payId]).catch(() => []);
    await mailUser(p.uid, (name) => (before.length ? plusMore : plusOn)({ name, plan: planOf(p.plan)!.name, amount: Math.round(p.amount / 100), until, payId: p.payId }));
  }
  return until;
}

/** A payment refunded in full (or a dispute lost): its days come off at once. Checked with Razorpay, not the message. */
export async function revoke(payId: string, why: "refund" | "dispute"): Promise<{ uid: string; until: number } | null> {
  if (why === "refund") {
    const pay = await rzp<{ amount: number; amount_refunded?: number }>(`/payments/${encodeURIComponent(payId)}`);
    if ((pay.amount_refunded || 0) < pay.amount) return null; // a partial refund keeps Plus
  }
  // only the first report changes anything (Razorpay sends refund.created and refund.processed)
  const r = await withPlus(() => d1All<{ user_id: string; plan: string; amount: number }>("UPDATE plus_pay SET refunded = 1 WHERE pay_id = ? AND COALESCE(refunded, 0) = 0 RETURNING user_id, plan, amount", [payId]));
  const row = r[0]; if (!row) return null;
  const until = await recompute(row.user_id);
  if (why === "refund") await mailUser(row.user_id, (name) => plusRefund({ name, plan: planOf(row.plan)?.name || "Plus", amount: Math.round(row.amount / 100), payId }));
  return { uid: row.user_id, until };
}

/** Checks a payment with Razorpay itself (never trusting the browser): paid, the right amount, for this order. */
export async function settle(orderId: string, payId: string): Promise<{ uid: string; until: number } | null> {
  type Pay = { id: string; order_id: string; status: string; amount: number; currency: string };
  type Order = { id: string; amount: number; notes?: { user?: string; plan?: string } };
  const [pay, order] = await Promise.all([rzp<Pay>(`/payments/${encodeURIComponent(payId)}`), rzp<Order>(`/orders/${encodeURIComponent(orderId)}`)]);
  const plan = planOf(order.notes?.plan), uid = order.notes?.user || "";
  // the order was made by this server (only it has the key), so its amount is the price at the time it was made
  if (!plan || !uid || pay.order_id !== order.id || pay.amount !== order.amount) return null;
  if (pay.status === "authorized") await rzp(`/payments/${encodeURIComponent(payId)}/capture`, { amount: pay.amount, currency: pay.currency });
  else if (pay.status !== "captured") return null;
  return { uid, until: await grantPlus({ uid, plan: plan.id, payId, orderId, amount: pay.amount }) };
}

// ---- a small signed cookie, so downloads know about Plus the moment it is paid for (plusOf remembers "none" for a minute)
export const PLUS_COOKIE = "rw_p";
export async function plusCookie(uid: string, until: number) {
  // at most 12 hours: after a refund the cookie runs out soon even if this browser never asks again
  const end = Math.min(until, Date.now() + 12 * 3600_000), v = `${uid}.${end}`;
  const age = Math.max(0, Math.floor((end - Date.now()) / 1000));
  return `${PLUS_COOKIE}=${v}.${await macOf(`plus:${v}`)}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
}
export async function plusFromCookie(req: Request, uid: string): Promise<boolean> {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)rw_p=([0-9a-f-]{36})\.(\d{10,15})\.([A-Za-z0-9_-]{20,})/i);
  if (!m || m[1] !== uid || Number(m[2]) < Date.now()) return false; // another account's Plus on this browser doesn't count
  try { return same(m[3], await macOf(`plus:${m[1]}.${m[2]}`)); } catch { return false; }
}

/** Once a day (lib/digest runDigest): 3 days left, the last day, ended, and one hello a week later (lib/plusRule). An
 *  email that couldn't go out isn't marked, so the next run tries it again. */
export async function plusReminders() {
  const now = Date.now(), iso = (d: number) => new Date(now + d * 86400_000).toISOString(), out: Record<string, number> = {};
  const rows = await withPlus(() => d1All<PlusRow & { user_id: string; plan: string | null }>("SELECT user_id, until, plan, warned, ended_mail FROM plus WHERE COALESCE(test, 1) = ? AND until > ? AND until <= ?", [mode(), iso(-10), iso(3)]));
  for (const p of rows) {
    const due = plusMail(p, now), until = Date.parse(p.until); if (!due) continue;
    const r = await mailUser(p.user_id, (name) => due === "ending" ? plusEnding({ name, plan: planOf(p.plan)?.name || "Plus", until, left: Math.ceil((until - now) / 86400_000) }) : due === "last" ? plusLastDay({ name, until }) : due === "ended" ? plusEnded({ name }) : plusBack({ name }));
    if (r.startsWith("failed") || r === "mail-not-set-up") { out[r] = (out[r] || 0) + 1; continue; }
    out[due] = (out[due] || 0) + 1;
    await d1Batch([{ sql: `UPDATE plus SET ${due === "ending" || due === "last" ? "warned" : "ended_mail"} = ? WHERE user_id = ?`, params: [due === "last" || due === "back" ? `${p.until}|${due}` : p.until, p.user_id] }]);
  }
  return out;
}

/** Once a day: refunds of the last two days that Razorpay's own message didn't bring us. revoke() acts once per payment. */
export async function plusRefunds() {
  if (!rzpReady() || rzpTest()) return 0;
  const now = Math.floor(Date.now() / 1000), { items } = await rzp<{ items: { payment_id: string }[] }>(`/refunds?from=${now - 50 * 3600}&to=${now}&count=100`);
  let n = 0; for (const r of items) if (await revoke(r.payment_id, "refund")) n++;
  return n;
}
/** Once a day: whoever tried to pay in the last day or so and didn't get through (Razorpay calls such an order
 *  "attempted"), once per order, unless they have Plus by now. Asked for daily, not sent the moment it fails: most
 *  people try again within a minute. */
export async function plusFailures() {
  if (!rzpReady() || rzpTest()) return 0;
  const now = Math.floor(Date.now() / 1000);
  const { items } = await rzp<{ items: { id: string; status: string; amount: number; notes?: { user?: string; plan?: string } }[] }>(`/orders?from=${now - 26 * 3600}&to=${now - 1800}&count=100`);
  const byUser = new Map(items.filter((o) => o.status === "attempted" && o.notes?.user && planOf(o.notes.plan)).map((o) => [o.notes!.user!, o]));
  let n = 0;
  for (const [uid, o] of byUser) {
    if (await isPlus(uid)) continue;
    if (!(await once(`payfail-${o.id}`, uid))) continue;
    await mailUser(uid, (name) => plusFailed({ name, plan: planOf(o.notes!.plan)!.name, amount: Math.round(o.amount / 100) })); n++;
  }
  return n;
}
