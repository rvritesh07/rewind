import { macOf } from "./auth";
import { d1All, d1Batch, d1One, d1Run, withTable } from "./d1";
import type { Post, PostCard } from "./blogPost";

// Rewind's blog on D1. An article goes live by itself once its time comes (every read asks "is it due?"), so nothing has
// to run on a schedule. Written and changed in Admin → Blog. The author is whoever added it: the name they gave, and their
// account's own photo (looked up when the article is read, so a new photo shows by itself).
export const POSTS_TABLE = "CREATE TABLE IF NOT EXISTS posts (slug TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', alt TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', author TEXT NOT NULL DEFAULT '', author_id TEXT NOT NULL DEFAULT '', seo_title TEXT NOT NULL DEFAULT '', ai INTEGER NOT NULL DEFAULT 1, talk INTEGER NOT NULL DEFAULT 1, ready INTEGER NOT NULL DEFAULT 0, publish_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))";
const DUE = "status = 'on' AND publish_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now')";

export const livePosts = (limit = 100) => d1All<PostCard & Pick<Post, "updated_at">>(`SELECT slug, title, description, image, alt, topic, publish_at, updated_at FROM posts WHERE ${DUE} ORDER BY publish_at DESC LIMIT ?`, [limit]);
export const livePost = async (slug: string) => (/^[a-z0-9-]{3,90}$/.test(slug) ? d1One<Post>(`SELECT posts.*, (SELECT avatar_url FROM users WHERE id = posts.author_id) photo FROM posts WHERE slug = ? AND ${DUE}`, [slug]) : null);

// post_work: changes to an article readers can already see (or that is on its way out), kept apart until they're put out.
// post_versions: earlier versions. post_voice: the article read aloud (scripts/voice.ts makes it). post_stats: a row a day and one ('all') for ever. post_claps: how many each reader gave.
const MORE = ["CREATE TABLE IF NOT EXISTS post_work (slug TEXT PRIMARY KEY, data TEXT NOT NULL, by TEXT NOT NULL, at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS post_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL, at TEXT NOT NULL, by TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, description TEXT NOT NULL, body TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS post_versions_slug ON post_versions (slug, id)",
  "CREATE TABLE IF NOT EXISTS post_voice (slug TEXT PRIMARY KEY, path TEXT NOT NULL, secs INTEGER NOT NULL, hash TEXT NOT NULL, at TEXT NOT NULL)"];
const COUNTS = ["CREATE TABLE IF NOT EXISTS post_stats (slug TEXT NOT NULL, day TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, reads INTEGER NOT NULL DEFAULT 0, shares INTEGER NOT NULL DEFAULT 0, claps INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (slug, day)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS post_claps (slug TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (slug, who)) WITHOUT ROWID"];
const makeCounts = () => d1Batch(COUNTS.map((sql) => ({ sql })));
let made: Promise<void> | null = null;
/** The tables, and the columns that came later; once for each running copy of the site, and only from the admin's side. */
const make = () => (made ??= makeAll().catch((e) => { made = null; throw e; }));
async function makeAll() {
  await d1Batch([POSTS_TABLE, ...MORE, ...COUNTS].map((sql) => ({ sql })));
  for (const c of ["seo_title TEXT NOT NULL DEFAULT ''", "ai INTEGER NOT NULL DEFAULT 1", "talk INTEGER NOT NULL DEFAULT 1", "ready INTEGER NOT NULL DEFAULT 0"]) {
    if (await d1Run(`SELECT ${c.split(" ")[0]} FROM posts LIMIT 1`).then(() => true, () => false)) continue;
    await d1Run(`ALTER TABLE posts ADD COLUMN ${c}`).catch((e) => { if (!/duplicate column/i.test(String(e))) throw e; });
  }
}

export const allPosts = async () => { await make(); return d1All<Post>("SELECT * FROM posts ORDER BY publish_at DESC LIMIT 300"); };
export const onePost = async (slug: string) => { await make(); return d1One<Post>("SELECT * FROM posts WHERE slug = ?", [slug]); };
/** Saves an article, new or changed. A new one never takes the place of one already at that address. */
export async function savePost(p: Post, isNew: boolean): Promise<boolean> {
  const v = [p.title, p.description, p.body, p.image, p.alt, p.topic, p.status, p.publish_at, p.author, p.seo_title || "", p.ai ?? 1, p.talk ?? 1, p.ready || 0];
  const r = await d1One<{ slug: string }>(isNew
    ? "INSERT INTO posts (title, description, body, image, alt, topic, status, publish_at, author, seo_title, ai, talk, ready, author_id, slug) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (slug) DO NOTHING RETURNING slug"
    : "UPDATE posts SET title = ?, description = ?, body = ?, image = ?, alt = ?, topic = ?, status = ?, publish_at = ?, author = ?, seo_title = ?, ai = ?, talk = ?, ready = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE slug = ? RETURNING slug", isNew ? [...v, p.author_id, p.slug] : [...v, p.slug]);
  return !!r;
}

// ---- the writing board
const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
/** Saves a draft while it's being written. `seen`: when it was last saved, as the writer's screen knows it; null when it has changed since (another tab, another person), so nobody's words are overwritten. */
export async function saveDraft(p: Post, seen: string): Promise<string | null> {
  const r = await d1One<{ at: string }>(`UPDATE posts SET title = ?, description = ?, body = ?, image = ?, alt = ?, topic = ?, author = ?, seo_title = ?, ai = ?, talk = ?, updated_at = ${NOW} WHERE slug = ? AND status = 'draft' AND updated_at = ? RETURNING updated_at at`,
    [p.title, p.description, p.body, p.image, p.alt, p.topic, p.author, p.seo_title, p.ai, p.talk, p.slug, seen]); return r?.at || null;
}
export type Work = Post & { at: string };
/** The same for an article that is live or has its day: readers go on seeing the old one until it's put out. */
export async function saveWork(p: Post, by: string, seen: string): Promise<string | null> {
  const r = await d1One<{ at: string }>(`INSERT INTO post_work (slug, data, by, at) SELECT ?1, ?2, ?3, ${NOW} WHERE ?4 = '' OR EXISTS (SELECT 1 FROM post_work WHERE slug = ?1) ON CONFLICT (slug) DO UPDATE SET data = excluded.data, by = excluded.by, at = excluded.at WHERE post_work.at = ?4 RETURNING at`, [p.slug, JSON.stringify(p), by, seen]); return r?.at || null;
}
export const dropWork = (slug: string) => d1Run("DELETE FROM post_work WHERE slug = ?", [slug]);
export async function allWork(): Promise<Record<string, Work>> {
  return Object.fromEntries((await d1All<{ slug: string; data: string; at: string }>("SELECT slug, data, at FROM post_work")).map((w) => [w.slug, { ...(JSON.parse(w.data) as Post), at: w.at }]));
}
/** Gives a new article its real address. False: another article has it. */
export async function moveDraft(from: string, to: string): Promise<boolean> {
  if (await d1One("SELECT slug FROM posts WHERE slug = ?", [to])) return false;
  await d1Batch([{ sql: "UPDATE posts SET slug = ? WHERE slug = ?", params: [to, from] }, { sql: "UPDATE post_versions SET slug = ? WHERE slug = ?", params: [to, from] }]); return true;
}

const EVERY = 10 * 60_000; // while someone writes, a version is kept every ten minutes; and each time it's put out
export type Version = { id: number; at: string; by: string; title: string; description: string; body: string };
export async function keepVersion(p: Post, by: string, always = false) {
  const last = await d1One<Version>("SELECT * FROM post_versions WHERE slug = ? ORDER BY id DESC LIMIT 1", [p.slug]);
  if (last && last.body === p.body && last.title === p.title && last.description === p.description) return;
  if (!always && last && Date.now() - Date.parse(last.at) < EVERY) return;
  await d1Batch([{ sql: `INSERT INTO post_versions (slug, at, by, title, description, body) VALUES (?, ${NOW}, ?, ?, ?, ?)`, params: [p.slug, by, p.title, p.description, p.body] },
    { sql: "DELETE FROM post_versions WHERE slug = ?1 AND id NOT IN (SELECT id FROM post_versions WHERE slug = ?1 ORDER BY id DESC LIMIT 40)", params: [p.slug] }]);
}
export const versionsOf = (slug: string) => d1All<Version>("SELECT id, at, by, title, description, body FROM post_versions WHERE slug = ? ORDER BY id DESC LIMIT 40", [slug]);

/** The secret part of a draft's link: whoever has the link can read the draft, nobody can guess it. */
export const draftKey = async (slug: string) => (await macOf(`draft:${slug}`)).slice(0, 24);
export async function draftPost(slug: string, key: string): Promise<Post | null> {
  if (!/^[a-z0-9-]{3,90}$/.test(slug) || key !== (await draftKey(slug))) return null;
  const p = await d1One<Post & { data: string | null }>("SELECT posts.*, (SELECT avatar_url FROM users WHERE id = posts.author_id) photo, (SELECT data FROM post_work WHERE slug = posts.slug) data FROM posts WHERE slug = ? AND status <> 'gone'", [slug]);
  return p && { ...p, ...(p.data ? (JSON.parse(p.data) as Post) : {}), photo: p.photo };
}

// ---- readers: views, reads (30 seconds on the page), shares and claps
export type Counts = { views: number; reads: number; shares: number; claps: number };
const add = (slug: string, what: keyof Counts, n: number) => ({ sql: `INSERT INTO post_stats (slug, day, ${what}) VALUES (?1, 'all', ?2), (?1, date('now', '+330 minutes'), ?2) ON CONFLICT (slug, day) DO UPDATE SET ${what} = ${what} + excluded.${what}`, params: [slug, n] });
export const isOut = async (slug: string) => /^[a-z0-9-]{3,90}$/.test(slug) && !!(await d1One(`SELECT 1 x FROM posts WHERE slug = ? AND ${DUE}`, [slug]));
export const countOne = (slug: string, what: "views" | "reads" | "shares") => withTable(() => d1Batch([add(slug, what, 1)]), makeCounts);
export const CLAPS = 50; // the most one reader can give an article
/** A reader's claps so far, `n` in all; returns everyone's. */
export async function clap(slug: string, who: string, n: number): Promise<number> {
  return withTable(async () => {
    const had = (await d1One<{ n: number }>("SELECT n FROM post_claps WHERE slug = ? AND who = ?", [slug, who]))?.n || 0; const now = Math.min(CLAPS, Math.floor(n) || 0);
    if (now > had) await d1Batch([{ sql: "INSERT INTO post_claps (slug, who, n) VALUES (?, ?, ?) ON CONFLICT (slug, who) DO UPDATE SET n = MAX(n, excluded.n)", params: [slug, who, now] }, add(slug, "claps", now - had)]);
    return (await countsOf(slug)).claps;
  }, makeCounts);
}
export const countsOf = async (slug: string): Promise<Counts> => (await d1One<Counts>("SELECT views, reads, shares, claps FROM post_stats WHERE slug = ? AND day = 'all'", [slug]).catch(() => null)) || { views: 0, reads: 0, shares: 0, claps: 0 };
/** Every article's numbers for the admin: for ever ('all') and each of the last 30 days. */
export const allCounts = () => d1All<Counts & { slug: string; day: string }>("SELECT slug, day, views, reads, shares, claps FROM post_stats WHERE day = 'all' OR day > date('now', '+330 minutes', '-30 days') ORDER BY day");

// ---- read aloud
export type Voice = { path: string; secs: number; hash: string; at: string };
export const voiceOf = (slug: string) => d1One<Voice>("SELECT path, secs, hash, at FROM post_voice WHERE slug = ?", [slug]).catch(() => null); // no recording yet: no Listen button
/** Articles that are out or have their day, changed since they were last read aloud. */
export const unread = async () => { await make(); return d1All<Post & { was: string | null }>("SELECT posts.*, v.hash was FROM posts LEFT JOIN post_voice v ON v.slug = posts.slug WHERE posts.status = 'on' AND (v.slug IS NULL OR v.at < posts.updated_at) ORDER BY posts.publish_at LIMIT 12"); };
export const saveVoice = (slug: string, v: Voice) => d1Run("INSERT INTO post_voice (slug, path, secs, hash, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (slug) DO UPDATE SET path = excluded.path, secs = excluded.secs, hash = excluded.hash, at = excluded.at", [slug, v.path, v.secs, v.hash, v.at]);
/** The words are the ones already recorded (only the cover or topic changed): nothing to record. */
export const sameVoice = (slug: string, at: string) => d1Run("UPDATE post_voice SET at = ? WHERE slug = ?", [at, slug]);
