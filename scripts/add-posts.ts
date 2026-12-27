// Puts written articles (posts/*.md, on the preview branch) into Admin → Blog, each with its own day. Only ever adds: an
// article already there, edited or deleted, is left exactly as it is.
//   DATA_SYNC_KEY=… npx tsx --conditions=react-server scripts/add-posts.ts   (CHECK=1: only say what's wrong with them)
import { readdirSync, readFileSync } from "node:fs";
import { allPosts, savePost } from "../lib/blog";
import { cleanPost, type Post } from "../lib/blogPost";

async function main() {
  const ready = readdirSync("posts").filter((f) => f.endsWith(".md")).map((f) => {
    const [, head, body] = readFileSync(`posts/${f}`, "utf8").match(/^([\s\S]*?)\n---\n([\s\S]*)$/)!;
    const h = Object.fromEntries(head.split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
    const p = cleanPost({ ...h, body, publish_at: h.at, status: "on" }, { slug: h.slug } as Post); if (typeof p === "string") throw new Error(`${f}: ${p}`); return p;
  });
  if (!process.env.CHECK) await allPosts(); // makes the table the first time
  for (const p of ready) console.log(`${process.env.CHECK ? "fine" : (await savePost(p, true)) ? "added" : "already there"}: ${p.publish_at} ${p.title}`);
}
main().catch((e) => { console.error((e as Error).message); process.exit(1); });
