import { NextResponse } from "next/server";
import { d1All, d1Batch, d1One, d1Run } from "@/lib/d1";
import { emailCode, useCode, tooMany } from "@/lib/auth";
import { personOf, roleOf, isFullRole } from "@/lib/roles";
import { isAdminUser } from "@/lib/people";
import { mailUser, sendCode } from "@/lib/mail";
import { accountBack, accountPaused } from "@/lib/emailTemplates";
import { deleteAccount } from "@/lib/accounts";
import { BANS, ban, FOREVER, unban, untilFor, LENGTHS, type Length } from "@/lib/bans";

// Admin → Students: every account, its Plus status and payments. Owner and admins only; nothing is cached anywhere.
//   GET ?q=&f=all|active|plus|paid&page=   the list (50 a page) and the totals
//   GET ?id=                               one student: their payments, uploads and saves
//   POST {action: "suspend", id, len: 1d|7d|30d|forever, reason}  suspends the account (lib/bans); a note for the team
//   POST {action: "unsuspend", id}         lifts it. Both reversible, so a confirmation box is enough (no code); audited.
//   POST {action: "code"}                  a one-time code to the admin's own email, to confirm a deletion
//   POST {action: "delete", id, email, code}  deletes the account (lib/accounts): the student's email typed again and
//                                          the admin's code, both required; written to admin_audit either way
// Industry practice for destructive admin actions (GitHub "sudo mode", Google, Stripe): re-verify the admin with a fresh
// code, make them type what they're deleting, and keep an audit trail.
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/;
const NO = { headers: { "cache-control": "no-store, private" } };
const AUDIT = "CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id TEXT NOT NULL, admin_email TEXT, action TEXT NOT NULL, target_id TEXT, target_email TEXT, result TEXT, at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))";
const PLUS = ["CREATE TABLE IF NOT EXISTS plus (user_id TEXT PRIMARY KEY, until TEXT NOT NULL, plan TEXT, test INTEGER, at TEXT DEFAULT CURRENT_TIMESTAMP)",
  "CREATE TABLE IF NOT EXISTS plus_pay (pay_id TEXT PRIMARY KEY, order_id TEXT, user_id TEXT NOT NULL, plan TEXT, amount INTEGER, test INTEGER, refunded INTEGER DEFAULT 0, at TEXT DEFAULT CURRENT_TIMESTAMP)"];
let made = false;
const tables = async () => { if (!made) { for (const t of [AUDIT, BANS, ...PLUS]) await d1Run(t); made = true; } };
async function admin(req: Request) {
  const p = await personOf(req); if (!p) return null;
  return isFullRole(await roleOf(p)) ? p : null;
}
const audit = (a: { id: string; email: string | null }, action: string, target: string | null, targetEmail: string | null, result: string) =>
  d1Run("INSERT INTO admin_audit (admin_id, admin_email, action, target_id, target_email, result) VALUES (?, ?, ?, ?, ?, ?)", [a.id, a.email, action, target, targetEmail, result]).catch(() => {});

export async function GET(req: Request) {
  const a = await admin(req); if (!a) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  try { await tables(); } catch (e) { return NextResponse.json({ error: `Couldn't load accounts: ${(e as Error).message.slice(0, 200)}` }, { status: 500 }); }
  const u = new URL(req.url); const id = u.searchParams.get("id");
  if (id) {
    if (!UUID.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
    const [user] = await d1All("SELECT id, email, full_name, created_at, last_sign_in_at, email_confirmed_at, google_sub IS NOT NULL AS google, password_hash IS NOT NULL AS password FROM users WHERE id = ?", [id]);
    if (!user) return NextResponse.json({ error: "not found" }, { status: 404 });
    const [plus] = await d1All("SELECT plan, until, test FROM plus WHERE user_id = ?", [id]);
    const pays = await d1All("SELECT pay_id, plan, amount, test, refunded, at FROM plus_pay WHERE user_id = ? ORDER BY at DESC LIMIT 50", [id]);
    const uploads = await d1All("SELECT p.id, s.name AS subject, p.year, p.published, p.created_at FROM papers p JOIN subjects s ON s.id = p.subject_id WHERE p.uploaded_by = ? ORDER BY p.created_at DESC LIMIT 30", [id]);
    const saved = await d1One<{ n: number }>("SELECT COUNT(*) AS n FROM saved_papers WHERE user_id = ?", [id]);
    const admin = await isAdminUser(id);
    const susp = await d1One("SELECT until, reason, at FROM user_bans WHERE user_id = ? AND until > strftime('%Y-%m-%dT%H:%M:%fZ','now')", [id]);
    return NextResponse.json({ user, plus: plus || null, pays, uploads, saved: saved?.n || 0, admin, ban: susp || null }, NO);
  }
  const q = (u.searchParams.get("q") || "").trim().toLowerCase().slice(0, 80); const f = u.searchParams.get("f") || "all";
  const page = Math.max(0, Math.min(1000, Number(u.searchParams.get("page")) || 0));
  const where: string[] = []; const args: unknown[] = [];
  if (q) { where.push("(lower(u.email) LIKE ? OR lower(COALESCE(u.full_name, '')) LIKE ?)"); args.push(`%${q}%`, `%${q}%`); }
  if (f === "active") where.push("u.last_sign_in_at >= datetime('now', '-30 days')");
  if (f === "plus") where.push("pl.until > strftime('%Y-%m-%dT%H:%M:%fZ','now') AND COALESCE(pl.test, 0) = 0");
  if (f === "banned") where.push("bn.until > strftime('%Y-%m-%dT%H:%M:%fZ','now')");
  if (f === "paid") where.push("EXISTS (SELECT 1 FROM plus_pay x WHERE x.user_id = u.id AND COALESCE(x.test, 0) = 0)");
  const W = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const J = "FROM users u LEFT JOIN plus pl ON pl.user_id = u.id LEFT JOIN user_bans bn ON bn.user_id = u.id";
  try {
    // the page of 50 is picked first, so the per-account counts below run for those 50 rows only, not every account
    const [rows, [n], [t]] = await d1Batch([{ sql: `SELECT u.*,
        (SELECT COUNT(*) FROM plus_pay x WHERE x.user_id = u.id AND COALESCE(x.test, 0) = 0 AND COALESCE(x.refunded, 0) = 0) AS pays,
        (SELECT COALESCE(SUM(amount), 0) FROM plus_pay x WHERE x.user_id = u.id AND COALESCE(x.test, 0) = 0 AND COALESCE(x.refunded, 0) = 0) AS paid,
        (SELECT COUNT(*) FROM papers p WHERE p.uploaded_by = u.id AND p.published) AS uploads
      FROM (SELECT u.id, u.email, u.full_name, u.created_at, u.last_sign_in_at, u.email_confirmed_at IS NOT NULL AS confirmed,
        pl.plan, pl.until, pl.test, CASE WHEN bn.until > strftime('%Y-%m-%dT%H:%M:%fZ','now') THEN bn.until END AS banned
        ${J} ${W} ORDER BY u.created_at DESC LIMIT 50 OFFSET ?) u ORDER BY u.created_at DESC`, params: [...args, page * 50] },
      { sql: `SELECT COUNT(*) AS n ${J} ${W}`, params: args },
      { sql: `SELECT COUNT(*) AS users,
        SUM(created_at >= datetime('now', '-7 days')) AS new7,
        SUM(last_sign_in_at >= datetime('now', '-30 days')) AS active30,
        (SELECT COUNT(*) FROM plus WHERE until > strftime('%Y-%m-%dT%H:%M:%fZ','now') AND COALESCE(test, 0) = 0) AS plus,
        (SELECT COALESCE(SUM(amount), 0) FROM plus_pay WHERE COALESCE(test, 0) = 0 AND COALESCE(refunded, 0) = 0) AS revenue
      FROM users` }]);
    return NextResponse.json({ rows, total: Number(n?.n) || 0, page, totals: t }, NO);
  } catch (e) { // owner and admins only, so the real reason is shown rather than a bare "error 500"
    console.error("admin students", (e as Error).message);
    return NextResponse.json({ error: `Couldn't load accounts: ${(e as Error).message.slice(0, 200)}` }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const a = await admin(req); if (!a) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  await tables();
  const b = (await req.json().catch(() => null)) as { action?: string; id?: string; email?: string; code?: string; len?: string; reason?: string } | null;
  if (b?.action === "suspend" || b?.action === "unsuspend") {
    if (!UUID.test(String(b.id))) return NextResponse.json({ error: "bad id" }, { status: 400 });
    const t = await d1One<{ email: string }>("SELECT email FROM users WHERE id = ?", [b.id!]);
    if (!t) return NextResponse.json({ error: "This account no longer exists." }, { status: 404 });
    if (b.action === "unsuspend") { await unban(b.id!); await audit(a, "unsuspend", b.id!, t.email, "lifted"); await mailUser(b.id!, (name) => accountBack({ name })); return NextResponse.json({ ok: true }, NO); }
    if (b.id === a.id || (await isAdminUser(b.id!))) { await audit(a, "suspend", b.id!, t.email, "refused: admin account"); return NextResponse.json({ error: "Team accounts can't be suspended. Remove their role first." }, { status: 403 }); }
    if (!(String(b.len) in LENGTHS)) return NextResponse.json({ error: "Pick how long." }, { status: 400 });
    const reason = String(b.reason || "").trim().slice(0, 300); if (!reason) return NextResponse.json({ error: "Write why, for the team's record." }, { status: 400 });
    const until = untilFor(b.len as Length);
    await ban(b.id!, until, reason, a.id); await audit(a, "suspend", b.id!, t.email, `until ${until}: ${reason}`);
    await mailUser(b.id!, (name) => accountPaused({ name, until: until >= FOREVER ? null : Date.parse(until) })); // the reason stays with the team
    return NextResponse.json({ ok: true, until }, NO);
  }
  if (b?.action === "code") {
    if (await tooMany([`ac:${a.id}`], 5)) return NextResponse.json({ error: "Too many codes this hour. Please wait a little." }, { status: 429 });
    const me = await d1One<{ email: string }>("SELECT email FROM users WHERE id = ?", [a.id]); if (!me) return NextResponse.json({ error: "not allowed" }, { status: 403 });
    await sendCode(me.email, "admin", await emailCode(a.id, "admin"));
    await audit(a, "code sent", null, null, "ok");
    return NextResponse.json({ ok: true, to: me.email.replace(/^(.).*(@.*)$/, "$1•••$2") }, NO);
  }
  if (b?.action === "delete") {
    if (!UUID.test(String(b.id))) return NextResponse.json({ error: "bad id" }, { status: 400 });
    if (await tooMany([`ad:${a.id}`], 10)) return NextResponse.json({ error: "Too many tries. Please wait a little." }, { status: 429 });
    const t = await d1One<{ email: string }>("SELECT email FROM users WHERE id = ?", [b.id!]);
    if (!t) return NextResponse.json({ error: "This account no longer exists." }, { status: 404 });
    if (b.id === a.id || (await isAdminUser(b.id!))) { await audit(a, "delete", b.id!, t.email, "refused: admin account"); return NextResponse.json({ error: "Team accounts can't be deleted here. Remove their role first." }, { status: 403 }); }
    if (String(b.email || "").trim().toLowerCase() !== t.email.toLowerCase()) return NextResponse.json({ error: "The email you typed doesn't match this account." }, { status: 400 });
    const c = await useCode(a.id, "admin", String(b.code || "").trim());
    if (c !== "ok") { await audit(a, "delete", b.id!, t.email, `refused: code ${c}`); return NextResponse.json({ error: c === "expired" ? "That code has expired. Ask for a new one." : "That code isn't right." }, { status: 400 }); }
    try { await deleteAccount(b.id!); } catch (e) { await audit(a, "delete", b.id!, t.email, `failed: ${(e as Error).message.slice(0, 120)}`); return NextResponse.json({ error: "The account couldn't be deleted. Nothing was changed." }, { status: 503 }); }
    await audit(a, "delete", b.id!, t.email, "deleted");
    return NextResponse.json({ ok: true }, NO);
  }
  return NextResponse.json({ error: "Bad request" }, { status: 400 });
}
