import { after, NextResponse } from "next/server";
import { claimsOf, tooMany } from "@/lib/auth";
import { livePost } from "@/lib/blog";
import { cleanComment, shownName } from "@/lib/commentRule";
import { addComment, commentsOf, dropComment, looksFine } from "@/lib/comments";
import { isFullRole, roleOfId } from "@/lib/roles";
import { tellOwner } from "@/lib/tellOwner";

// Comments under an article (components/blog/Comments). Reading is open; writing needs an account with a confirmed email.
export const dynamic = "force-dynamic";
const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });
const list = async (slug: string, me?: string) => NextResponse.json({ list: await commentsOf(slug, me).catch(() => []) }, { headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") || ""; return list(slug, (await claimsOf(req))?.sub);
}
export async function POST(req: Request) {
  const c = await claimsOf(req); if (!c) return bad("Sign in to comment.", 401);
  if (!c.ec) return bad("Confirm your email first, then you can comment.", 403);
  const b = (await req.json().catch(() => ({}))) as { slug?: string; parent?: string; body?: string };
  const t = cleanComment(b.body); if ("error" in t) return bad(t.error);
  const post = await livePost(String(b.slug || "")); if (!post) return bad("That article isn't here any more.", 404);
  if (post.talk === 0) return bad("Comments are closed on this article.", 403);
  const team = isFullRole(await roleOfId(c.sub));
  if (!team && (await tooMany([`cm:u:${c.sub}`], 8))) return bad("That's a lot of comments. Try again in an hour.", 429);
  const on = team || (await looksFine(t.body));
  if (!(await addComment({ slug: post.slug, uid: c.sub, parent: b.parent ? String(b.parent) : null, body: t.body, on }))) return bad("The comment you replied to is gone.", 404);
  // a word on Ritesh's phone, so he can answer (at most 20 an hour)
  if (!team) after(() => tellOwner({ title: on ? "New comment on the blog" : "A comment is waiting for you", body: `${shownName(c.name || null)}: ${t.body.slice(0, 200)}\non "${post.title}"`, url: on ? `https://rewindpyq.com/blog/${post.slug}#comments` : "https://rewindpyq.com/admin?tab=blog" }));
  return list(post.slug, c.sub);
}
/** Your own comment, taken down by you. */
export async function DELETE(req: Request) {
  const c = await claimsOf(req); if (!c) return bad("Sign in first.", 401);
  const q = new URL(req.url).searchParams; await dropComment(q.get("id") || "", c.sub); return list(q.get("slug") || "", c.sub);
}
