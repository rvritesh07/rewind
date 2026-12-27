import { d1All, d1Batch, d1One } from "./d1";
import type { Post, PostCard } from "./blogPost";

// Rewind's blog on D1. An article goes live by itself once its time comes (every read asks "is it due?"), so nothing has
// to run on a schedule. Written and changed in Admin → Blog. The author is whoever added it: the name they gave, and their
// account's own photo (looked up when the article is read, so a new photo shows by itself).
export const POSTS_TABLE = "CREATE TABLE IF NOT EXISTS posts (slug TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', alt TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', author TEXT NOT NULL DEFAULT '', author_id TEXT NOT NULL DEFAULT '', publish_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))";
const DUE = "status = 'on' AND publish_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now')";

export const livePosts = (limit = 100) => d1All<PostCard>(`SELECT slug, title, description, image, alt, topic, publish_at FROM posts WHERE ${DUE} ORDER BY publish_at DESC LIMIT ?`, [limit]);
export const livePost = async (slug: string) => (/^[a-z0-9-]{3,90}$/.test(slug) ? d1One<Post>(`SELECT posts.*, (SELECT avatar_url FROM users WHERE id = posts.author_id) photo FROM posts WHERE slug = ? AND ${DUE}`, [slug]) : null);

export const allPosts = async () => (await d1Batch([{ sql: POSTS_TABLE }, { sql: "SELECT * FROM posts ORDER BY publish_at DESC LIMIT 300" }]))[1] as Post[];
/** Saves an article, new or changed. A new one never takes the place of one already at that address. */
export async function savePost(p: Post, isNew: boolean): Promise<boolean> {
  const v = [p.title, p.description, p.body, p.image, p.alt, p.topic, p.status, p.publish_at, p.author];
  const r = await d1One<{ slug: string }>(isNew
    ? "INSERT INTO posts (title, description, body, image, alt, topic, status, publish_at, author, author_id, slug) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (slug) DO NOTHING RETURNING slug"
    : "UPDATE posts SET title = ?, description = ?, body = ?, image = ?, alt = ?, topic = ?, status = ?, publish_at = ?, author = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE slug = ? RETURNING slug", isNew ? [...v, p.author_id, p.slug] : [...v, p.slug]);
  return !!r;
}
