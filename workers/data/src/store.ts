// Tables that live only in D1 (moved off Supabase): phone notifications, upload pop-ups, announcements, push keys.
// The website reads and writes them through /q (x-sync-key), as plain parameterised SQL.
type Stmt = { sql: string; params?: unknown[] };
let ready = false;
export async function ensureStore(db: D1Database) {
  if (ready) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS upload_notices (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, paper_id TEXT, title TEXT, detail TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), seen_at TEXT)"),
    db.prepare("CREATE INDEX IF NOT EXISTS upload_notices_user ON upload_notices (user_id, seen_at)"),
    db.prepare("CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), last_ok TEXT)"),
    db.prepare("CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs (user_id)"),
    db.prepare("CREATE TABLE IF NOT EXISTS announcements (id TEXT PRIMARY KEY, created_by TEXT, title TEXT NOT NULL, body TEXT NOT NULL, url TEXT NOT NULL DEFAULT '/', audience TEXT NOT NULL, audience_label TEXT, status TEXT NOT NULL DEFAULT 'scheduled', send_at TEXT NOT NULL, sent_at TEXT, reached INTEGER NOT NULL DEFAULT 0, delivered INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0, opened INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))"),
    db.prepare("CREATE TABLE IF NOT EXISTS announcement_log (announcement_id TEXT NOT NULL, user_id TEXT NOT NULL, sent_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), PRIMARY KEY (announcement_id, user_id))"),
    db.prepare("CREATE INDEX IF NOT EXISTS announcement_log_user ON announcement_log (user_id, sent_at)"),
    db.prepare("CREATE TABLE IF NOT EXISTS push_keys (id INTEGER PRIMARY KEY, public_key TEXT NOT NULL, private_key TEXT NOT NULL, hook_key TEXT NOT NULL, site_url TEXT NOT NULL)"),
  ]);
  ready = true;
}
/** Runs statements in one batch (all or nothing); returns each one's rows. */
export async function runStmts(db: D1Database, stmts: Stmt[]) {
  if (!Array.isArray(stmts) || !stmts.length || stmts.length > 200) throw new Error("bad statements");
  await ensureStore(db);
  const res = await db.batch(stmts.map((s) => db.prepare(String(s.sql)).bind(...(s.params || []).map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : typeof v === "object" && v !== null ? JSON.stringify(v) : v)))));
  return res.map((r) => r.results || []);
}
/** Every 5 minutes: if an announcement is due, ask the website to send it (it holds the push keys' sending code). */
export async function announceDue(db: D1Database, site: string, key: string) {
  await ensureStore(db);
  const due = await db.prepare("SELECT 1 FROM announcements WHERE status = 'scheduled' AND datetime(send_at) <= datetime('now') LIMIT 1").first();
  if (!due) return;
  await fetch(`${site.replace(/\/$/, "")}/api/push/announce`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": key }, body: '{"due":true}' });
}
