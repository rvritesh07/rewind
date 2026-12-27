import { slug } from "./util";

// One article of Rewind's blog (/blog): what it is, and the checks a saved one passes. The admin's form and the pages share
// this file; the database part is lib/blog.
export type Post = { slug: string; title: string; description: string; body: string; image: string; alt: string; topic: string; status: "on" | "draft" | "gone"; publish_at: string; updated_at: string; author: string; author_id: string; photo?: string | null };
export type PostCard = Pick<Post, "slug" | "title" | "description" | "image" | "alt" | "topic" | "publish_at">;
export const TOPICS = ["AI for study", "Exam news", "Study skills", "College life"];

/** The picture's address: one that ships with the site (/blog/…), or one an admin uploaded (stored like a notification's). */
export const postImage = (p: string) => (p.startsWith("/blog/") ? p : `/api/push/image?p=${encodeURIComponent(p)}`);
const IMAGE = /^(\/blog\/[a-z0-9-]+\.jpg|r2\/notify\/[0-9a-f-]{36}\.jpg)$/;
export const isLive = (p: Pick<Post, "status" | "publish_at">, now = Date.now()) => p.status === "on" && Date.parse(p.publish_at) <= now;
export const readMins = (body: string) => Math.max(1, Math.round(body.split(/\s+/).length / 200));
export const postDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** What the admin's form sent, cleaned; or the reason it can't be saved. An article keeps its address when its title changes. */
export function cleanPost(b: Record<string, unknown>, old?: Post): Post | string {
  const t = (k: string, n: number) => String(b[k] ?? "").replace(/\r\n?/g, "\n").trim().slice(0, n);
  const at = new Date(String(b.publish_at || "")); const status = b.status === "draft" ? "draft" : "on";
  const p: Post = { slug: old?.slug || slug(t("title", 140)).slice(0, 90).replace(/-+$/, ""), title: t("title", 140), description: t("description", 220), body: t("body", 40_000), image: t("image", 120), alt: t("alt", 200), topic: t("topic", 40), status, publish_at: isNaN(+at) ? "" : at.toISOString(), updated_at: "", author: t("author", 60), author_id: old?.author_id || "" };
  if (p.title.length < 8) return "Give it a title.";
  if (!/^[a-z0-9][a-z0-9-]{2,}$/.test(p.slug)) return "The title needs a few English letters, for its address.";
  if (p.author.length < 2) return "Say who wrote it.";
  if (!TOPICS.includes(p.topic)) return "Pick a topic.";
  if (!p.publish_at) return "Pick a day and time.";
  if (p.image && !IMAGE.test(p.image)) return "That picture can't be used.";
  if (status === "on" && !p.image) return "Add a picture, or save it as a draft.";
  if (status === "on" && (p.description.length < 40 || p.body.split(/\s+/).length < 300)) return "Too short to publish: write at least 300 words and a one-line summary, or save it as a draft.";
  return p;
}
