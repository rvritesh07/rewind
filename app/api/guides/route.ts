import { d1Run } from "@/lib/d1";
import { getGuide, sigOk } from "@/lib/guides";

// Ritesh's Publish / Skip links for a new guide (from the phone notification the guide job sends). Signed per guide.
export const dynamic = "force-dynamic";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const page = (msg: string, link?: string) => new Response(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font:18px system-ui;padding:40px;text-align:center;color:#141B34">${msg}${link ? `<p><a href="${link}">Open it</a></p>` : ""}</body>`, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
export async function GET(req: Request) {
  const u = new URL(req.url); const slug = u.searchParams.get("slug") || ""; const act = u.searchParams.get("act");
  if ((act !== "publish" && act !== "skip") || !sigOk(slug, act, u.searchParams.get("s"))) return page("This link isn't valid.");
  const g = await getGuide(slug); if (!g) return page("This guide no longer exists.");
  if (act === "publish") await d1Run("UPDATE guides SET status = 'published', published_at = COALESCE(published_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE slug = ?", [slug]);
  else await d1Run("UPDATE guides SET status = 'skipped' WHERE slug = ? AND status = 'pending'", [slug]);
  return act === "publish" ? page(`Published: “${esc(g.title)}”.`, `/guides/${slug}`) : page("Skipped. It won't be published.");
}
