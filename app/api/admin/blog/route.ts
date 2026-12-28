import { after, NextResponse } from "next/server";
import { isAdminRole, who } from "@/lib/whoServer";
import { logStaff } from "@/lib/roles";
import { allCounts, allPosts, allWork, draftKey, dropWork, keepVersion, moveDraft, onePost, saveDraft, savePost, saveWork, versionsOf } from "@/lib/blog";
import { adminComments, dropComment, heldComments, passComment } from "@/lib/comments";
import { addressOf, cleanPost, isLive, isTemp, tidyPost, TOPICS, type Post } from "@/lib/blogPost";
import { tellOwner } from "@/lib/tellOwner";

// Admin → Blog and its writing board. The owner and admins do everything; a writer sees and changes only their own drafts,
// and sends them to be checked: they can't put anything out.
export const dynamic = "force-dynamic";
const H = { headers: { "cache-control": "no-store" } };
const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });
type Me = { uid: string; full: boolean };
const mine = (p: Post, me: Me) => me.full || p.author_id === me.uid;
async function list(me: Me, extra: object = {}) {
  const [posts, work, counts, comments] = await Promise.all([allPosts(), allWork(), allCounts(), me.full ? adminComments() : []]);
  const own = posts.filter((p) => mine(p, me)), slugs = new Set(own.map((p) => p.slug));
  return NextResponse.json({ full: me.full, list: own, work: Object.fromEntries(Object.entries(work).filter(([s]) => slugs.has(s))), counts: counts.filter((c) => slugs.has(c.slug)), comments, ...extra }, H);
}
async function caller(req: Request): Promise<Me | null> { const w = await who(req, true); return w && (isAdminRole(w) || w.role === "writer") ? { uid: w.uid, full: isAdminRole(w) } : null; }

export async function GET(req: Request) {
  const me = await caller(req); if (!me) return bad("Team only.", 403);
  const q = new URL(req.url).searchParams;
  if (q.has("held")) return NextResponse.json({ held: me.full ? (await heldComments()) + (await allPosts()).filter((p) => p.ready && p.status === "draft").length : 0 }, H);
  if (q.has("versions")) { const p = await onePost(q.get("versions") || ""); return p && mine(p, me) ? NextResponse.json({ versions: await versionsOf(p.slug) }, H) : bad("That article isn't in the list any more.", 404); }
  return list(me);
}
export async function POST(req: Request) {
  const me = await caller(req); if (!me) return bad("Team only.", 403);
  const b = (await req.json().catch(() => ({}))) as { action?: string; slug?: string; id?: string; seen?: string; address?: string; post?: Record<string, unknown> };
  const a = b.action || ""; const post = b.post || {};
  try {
    if (a === "comment-pass" || a === "comment-drop") {
      if (!me.full) return bad("Admins only.", 403);
      await (a === "comment-pass" ? passComment : dropComment)(String(b.id || "")); await logStaff(me.uid, a === "comment-pass" ? "approved comment" : "deleted comment", String(b.id || "")); return list(me);
    }
    if (a === "start") { // the first words of a new article: from here it saves itself
      const p = tidyPost({ topic: TOPICS[0], publish_at: new Date().toISOString(), ai: 0, talk: 1, ...post, status: "draft" });
      const slug = `draft-${crypto.randomUUID().slice(0, 8)}`; await allPosts(); await savePost({ ...p, slug, author_id: me.uid }, true); await logStaff(me.uid, "started article", p.title || "Untitled", slug);
      return NextResponse.json({ slug, at: (await onePost(slug))!.updated_at }, H);
    }
    const old = await onePost(String(b.slug || "")); if (!old || !mine(old, me)) return bad("That article isn't in the list any more.", 404);
    if (!me.full && old.status !== "draft") return bad("This article is with the admin now, so it can't be changed here.", 403);

    if (a === "auto") { // saved while it's being written: a draft as it is, anything readers can see as a copy beside it
      if (old.status !== "draft" && !b.seen) await keepVersion(old, old.author_id, true); // the one readers have now, before the first change to it
      const p = tidyPost(post, old); const at = old.status === "draft" ? await saveDraft(p, String(b.seen || "")) : await saveWork(p, me.uid, String(b.seen || ""));
      if (!at) return bad("This article was changed in another window or by someone else. Copy anything you need, then open it again.", 409);
      await keepVersion(p, me.uid); return NextResponse.json({ at }, H);
    }
    if (a === "keep") { await keepVersion((await allWork())[old.slug] || old, me.uid, true); return NextResponse.json({}, H); } // before going back to an earlier one
    if (a === "link") return NextResponse.json({ path: `/blog/${old.slug}?draft=${await draftKey(old.slug)}` }, H);
    if (a === "discard") { await dropWork(old.slug); return list(me); }
    if (a === "ready" || a === "back") { // a writer is done; or the admin hands it back
      if (a === "back" && !me.full) return bad("Admins only.", 403);
      await savePost({ ...old, ready: a === "ready" ? 1 : 0 }, false); await logStaff(me.uid, a === "ready" ? "sent article to check" : "handed back article", old.title, old.slug);
      if (a === "ready" && !me.full) after(() => tellOwner({ title: "An article is ready for you", body: `${old.author}: ${old.title}`, url: "https://rewindpyq.com/admin?tab=blog", tag: "memo" }));
      return list(me);
    }
    if (a === "delete") { await savePost({ ...old, status: "gone", ready: 0 }, false); await logStaff(me.uid, "deleted article", old.title, old.slug); return list(me); }
    if (!me.full) return bad("Admins only.", 403);
    if (a === "restore" || a === "unpublish") {
      const w = (await allWork())[old.slug]; await savePost({ ...old, ...(w ? tidyPost(w as unknown as Record<string, unknown>, old) : {}), status: "draft" }, false); await dropWork(old.slug); // changes not out yet come along
      await logStaff(me.uid, a === "restore" ? "brought back article" : "took down article", old.title, old.slug); return list(me);
    }
    if (a === "put") { // out now, on its day, or changes to one that is out
      const p = cleanPost({ ...post, status: "on" }, old); if (typeof p === "string") return bad(p);
      let slug = old.slug;
      if (isTemp(slug)) { // its first time out: a real address
        slug = addressOf(String(b.address || "") || p.title); if (!/^[a-z0-9][a-z0-9-]{2,}$/.test(slug) || isTemp(slug)) return bad("The address needs a few English letters.");
        if (!(await moveDraft(old.slug, slug))) return bad("Another article already has this address. Change it a little.");
      }
      await savePost({ ...p, slug, ready: 0 }, false); await dropWork(old.slug); await keepVersion({ ...p, slug }, me.uid, true);
      await logStaff(me.uid, isLive(old) ? "updated article" : isLive(p) ? "published article" : "scheduled article", p.title, slug); return list(me, { slug });
    }
    return bad("Unknown action");
  } catch (e) { console.error("blog", (e as Error).message); return bad((e as Error).message, 500); }
}
