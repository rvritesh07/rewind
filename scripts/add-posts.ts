// Puts written articles (posts/*.md, on the preview branch) into Admin → Blog, each with its own day. An article
// already there is only replaced while nobody has touched it: one that was edited, published by hand or deleted stays as it is.
//   DATA_SYNC_KEY=… npx tsx --conditions=react-server scripts/add-posts.ts   (CHECK=1: only say what's wrong with them)
import { readdirSync, readFileSync } from "node:fs";
import { allPosts } from "../lib/blog";
import { d1All, d1One, d1Run } from "../lib/d1";
import { cleanPost, type Post } from "../lib/blogPost";

const put = (p: Post) => d1One(`INSERT INTO posts (slug, title, description, body, image, alt, topic, status, publish_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (slug) DO UPDATE SET title = excluded.title, description = excluded.description, body = excluded.body, image = excluded.image, alt = excluded.alt, topic = excluded.topic, publish_at = excluded.publish_at
  WHERE posts.updated_at = posts.created_at RETURNING slug`, [p.slug, p.title, p.description, p.body, p.image, p.alt, p.topic, p.status, p.publish_at]);
// the table made before articles had an author
const addAuthor = async () => { for (const c of ["author", "author_id"]) await d1Run(`ALTER TABLE posts ADD COLUMN ${c} TEXT NOT NULL DEFAULT ''`).catch((e) => { if (!/duplicate column/i.test(String(e))) throw e; }); };

async function main() {
  const ready = readdirSync("posts").filter((f) => f.endsWith(".md")).map((f) => {
    const [, head, body] = readFileSync(`posts/${f}`, "utf8").match(/^([\s\S]*?)\n---\n([\s\S]*)$/)!;
    const h = Object.fromEntries(head.split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
    const p = cleanPost({ ...h, body, publish_at: h.at, status: "on" }, { slug: h.slug } as Post); if (typeof p === "string") throw new Error(`${f}: ${p}`); return p;
  });
  if (!process.env.CHECK) { await allPosts(); await addAuthor(); } // makes the table the first time
  for (const p of ready) console.log(`${process.env.CHECK ? "fine" : (await put(p)) ? "in" : "left as it is (changed in Admin)"}: ${p.publish_at} ${p.title}`);
  // articles without an author yet are the owner's (also ones changed in Admin)
  const [own] = process.env.CHECK ? [] : await d1All<{ user_id: string }>("SELECT user_id FROM admins LIMIT 2").then((a) => (a.length === 1 ? a : []));
  if (own) for (const p of ready) await d1Run("UPDATE posts SET author = ?, author_id = ? WHERE slug = ? AND author = ''", [p.author, own.user_id, p.slug]);
}
main().catch((e) => { console.error((e as Error).message); process.exit(1); });
