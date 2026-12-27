import { NextResponse } from "next/server";
import { isAdminRole, who } from "@/lib/whoServer";
import { logStaff } from "@/lib/roles";
import { allPosts, savePost } from "@/lib/blog";
import { adminComments, dropComment, heldComments, passComment } from "@/lib/comments";
import { cleanPost, type Post } from "@/lib/blogPost";

// Admin → Blog: every article (scheduled, draft, live, deleted) and what can be done with one.
export const dynamic = "force-dynamic";
const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });
const list = async () => NextResponse.json({ list: await allPosts(), comments: await adminComments() }, { headers: { "cache-control": "no-store" } });

export async function GET(req: Request) { 
  if (!isAdminRole(await who(req, true))) return bad("Admins only.", 403);
  return new URL(req.url).searchParams.has("held") ? NextResponse.json({ held: await heldComments() }, { headers: { "cache-control": "no-store" } }) : list();
}
export async function POST(req: Request) {
  const w = await who(req, true); if (!isAdminRole(w)) return bad("Admins only.", 403);
  const b = (await req.json().catch(() => ({}))) as { action?: string; slug?: string; id?: string; post?: Record<string, unknown> };
  try {
    if (b.action === "new") {
      const p = cleanPost(b.post || {}); if (typeof p === "string") return bad(p);
      if (!(await savePost({ ...p, author_id: w!.uid }, true))) return bad("There is already an article with this title.");
      await logStaff(w!.uid, "added article", p.title, p.slug); return list();
    }
    if (b.action === "comment-pass" || b.action === "comment-drop") {
      await (b.action === "comment-pass" ? passComment : dropComment)(String(b.id || "")); await logStaff(w!.uid, b.action === "comment-pass" ? "approved comment" : "deleted comment", String(b.id || "")); return list();
    }
    const old = (await allPosts()).find((x) => x.slug === b.slug); if (!old) return bad("That article isn't in the list any more.", 404);
    const next: Post | string = b.action === "edit" ? cleanPost(b.post || {}, old)
      : b.action === "publish" ? cleanPost({ ...old, status: "on", publish_at: new Date().toISOString() }, old)
      : b.action === "delete" ? { ...old, status: "gone" }
      : b.action === "restore" ? { ...old, status: "draft" } : "Unknown action";
    if (typeof next === "string") return bad(next);
    await savePost(next, false); await logStaff(w!.uid, `${b.action} article`, next.title, next.slug); return list();
  } catch (e) { console.error("blog", (e as Error).message); return bad((e as Error).message, 500); }
}
