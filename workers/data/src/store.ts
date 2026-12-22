// Tables that live only in D1 (moved off Supabase): phone notifications, upload pop-ups, announcements, push keys.
// The website reads and writes them through /q (x-sync-key), as plain parameterised SQL.
type Stmt = { sql: string; params?: unknown[] };
/** Runs fn; only if a table is missing (a brand-new database) are the tables made, then fn runs again. Making them on
 *  every new worker copy instead (CREATE TABLE IF NOT EXISTS…) was a write to the database's home region, ~1.3 s, paid
 *  by many requests: Cloudflare starts new copies often. */
export async function withTables<T>(fn: () => Promise<T>, make: () => Promise<void>): Promise<T> {
  try { return await fn(); }
  catch (e) { if (!/no such table/i.test(String((e as Error)?.message))) throw e; await make(); return fn(); }
}
let ready = false;
export async function ensureStore(db: D1Database) {
  if (ready) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS upload_notices (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, paper_id TEXT, title TEXT, detail TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), seen_at TEXT)"),
    db.prepare("CREATE INDEX IF NOT EXISTS upload_notices_user ON upload_notices (user_id, seen_at)"),
    db.prepare("CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), last_ok TEXT)"),
    db.prepare("CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs (user_id)"),
    db.prepare("CREATE TABLE IF NOT EXISTS announcements (id TEXT PRIMARY KEY, created_by TEXT, title TEXT NOT NULL, body TEXT NOT NULL, url TEXT NOT NULL DEFAULT '/', audience TEXT NOT NULL, audience_label TEXT, status TEXT NOT NULL DEFAULT 'scheduled', send_at TEXT NOT NULL, sent_at TEXT, reached INTEGER NOT NULL DEFAULT 0, delivered INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0, opened INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), image TEXT)"),
    db.prepare("CREATE TABLE IF NOT EXISTS announcement_log (announcement_id TEXT NOT NULL, user_id TEXT NOT NULL, sent_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), PRIMARY KEY (announcement_id, user_id))"),
    db.prepare("CREATE INDEX IF NOT EXISTS announcement_log_user ON announcement_log (user_id, sent_at)"),
    db.prepare("CREATE TABLE IF NOT EXISTS team (email TEXT PRIMARY KEY, role TEXT NOT NULL, added_by TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))"),
    db.prepare("CREATE TABLE IF NOT EXISTS team_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), user_id TEXT, email TEXT, role TEXT, action TEXT NOT NULL, what TEXT, ref TEXT)"),
    db.prepare("CREATE INDEX IF NOT EXISTS team_log_at ON team_log (at)"),
    // sign-in (moved off Supabase Auth): accounts keep their ids and bcrypt password hashes
    db.prepare("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT, email_confirmed_at TEXT, full_name TEXT, avatar_url TEXT, google_sub TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), last_sign_in_at TEXT)"),
    db.prepare("CREATE TABLE IF NOT EXISTS auth_keys (k TEXT PRIMARY KEY, v TEXT NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS auth_links (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, expires_at TEXT NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS auth_rate (k TEXT NOT NULL, bucket TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (k, bucket))"),
    db.prepare("CREATE TABLE IF NOT EXISTS hit_counts (k TEXT NOT NULL, bucket INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, exp INTEGER NOT NULL, PRIMARY KEY (k, bucket))"),
    db.prepare("CREATE TABLE IF NOT EXISTS push_keys (id INTEGER PRIMARY KEY, public_key TEXT NOT NULL, private_key TEXT NOT NULL, hook_key TEXT NOT NULL, site_url TEXT NOT NULL)"),
  ]);
  // the same "no duplicates" rules Supabase had, now that the site writes these tables here (ON CONFLICT needs them).
  // One at a time and never fatal: a rule that can't be added is logged, everything else keeps working.
  for (const sql of ["CREATE INDEX IF NOT EXISTS crawl_items_status_at ON crawl_items (status, created_at)", "CREATE UNIQUE INDEX IF NOT EXISTS crawl_items_url_entry_key ON crawl_items (url, entry)", "CREATE UNIQUE INDEX IF NOT EXISTS papers_file_path_key ON papers (file_path)",
    "CREATE UNIQUE INDEX IF NOT EXISTS crawl_sources_url_key ON crawl_sources (url)", "CREATE INDEX IF NOT EXISTS papers_new ON papers (created_at) WHERE published", /* the digests: "what went up since…" */
    "CREATE INDEX IF NOT EXISTS papers_uploads ON papers (uploaded_by, created_at) WHERE origin = 'upload' AND published", "CREATE UNIQUE INDEX IF NOT EXISTS bodies_aishe_code_key ON bodies (aishe_code)"]) {
    try { await db.prepare(sql).run(); } catch (e) { console.error("unique rule", sql.split(" ON ")[0], (e as Error).message); }
  }
  // the search index keyed by each paper's rowid (see ftsTouch in index.ts): rebuilt once, then kept up to date
  try {
    await db.prepare("CREATE TABLE IF NOT EXISTS d1_meta (k TEXT PRIMARY KEY, v TEXT)").run();
    const v = await db.prepare("SELECT v FROM d1_meta WHERE k = 'fts'").first<{ v: string }>();
    if (v?.v !== "rowid-v1") await db.batch([
      db.prepare("DELETE FROM paper_fts"),
      db.prepare("INSERT INTO paper_fts (rowid, id, search) SELECT p.rowid, c.id, c.search FROM paper_catalog c JOIN papers p ON p.id = c.id WHERE c.published"),
      db.prepare("INSERT INTO d1_meta (k, v) VALUES ('fts', 'rowid-v1') ON CONFLICT (k) DO UPDATE SET v = excluded.v"),
    ]);
  } catch (e) { console.error("fts rebuild", (e as Error).message); }
  ready = true;
}
/** Runs statements in one batch (all or nothing); returns each one's rows. */
export async function runStmts(db: D1Database, stmts: Stmt[]) {
  if (!Array.isArray(stmts) || !stmts.length || stmts.length > 200) throw new Error("bad statements");
  const go = async () => (await db.batch(stmts.map((s) => db.prepare(String(s.sql)).bind(...(s.params || []).map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : typeof v === "object" && v !== null ? JSON.stringify(v) : v)))))).map((r) => r.results || []);
  return withTables(go, () => ensureStore(db));
}
/** Every 5 minutes: if an announcement is due, ask the website to send it (it holds the push keys' sending code). */
/** Once an hour: forget finished rate-limit counters and used-up sign-in links (small tables, cheap to sweep). */
export async function sweep(db: D1Database) {
  await ensureStore(db);
  const now = Math.floor(Date.now() / 1000), iso = new Date().toISOString(), day = new Date(Date.now() - 86400_000).toISOString().slice(0, 13);
  await db.batch([
    db.prepare("DELETE FROM hit_counts WHERE exp < ?").bind(now),
    db.prepare("DELETE FROM auth_rate WHERE bucket < ?").bind(day),
    db.prepare("DELETE FROM auth_links WHERE expires_at < ?").bind(iso),
  ]);
}
export async function announceDue(db: D1Database, site: (path: string, init: RequestInit) => Promise<Response>, key: string) {
  await ensureStore(db);
  const due = await db.prepare("SELECT 1 FROM announcements WHERE status = 'scheduled' AND datetime(send_at) <= datetime('now') LIMIT 1").first();
  if (!due) return;
  await site("/api/push/announce", { method: "POST", headers: { "content-type": "application/json", "x-sync-key": key }, body: '{"due":true}' });
}
