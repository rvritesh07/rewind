import { NextResponse } from "next/server";
import { isR2, r2Delete } from "@/lib/r2";
import { isFull, requestRole } from "@/lib/storageAuth";
import { adminClient } from "@/lib/supabaseAdmin";
import { coreClient } from "@/lib/coreDb";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const role = await requestRole(req);
  if (!role) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { paths?: string[]; orphans?: string[] };
  let paths = (b.paths || []).filter(isR2).slice(0, 500);
  // uploaders and reviewers may only clear away files no paper uses (e.g. a rejected Inbox item's copy)
  if (!isFull(role)) {
    if (paths.length) { const { data } = await coreClient().from("papers").select("file_path").in("file_path", paths); const used = new Set((data || []).map((r) => r.file_path)); paths = paths.filter((p) => !used.has(p)); }
    b.orphans = [];
  }
  for (const p of paths) await r2Delete(p).catch(() => {});
  // Leftover files in Supabase's own "papers" bucket (crawler copies that were never filed). Only files under auto/ and
  // only when no paper and no crawl item points at them — anything still in use is refused, not deleted.
  let orphansDeleted = 0; const kept: string[] = [];
  const orphans = (b.orphans || []).filter((p) => typeof p === "string" && /^auto\/[a-z0-9/_\-.]+\.pdf$/i.test(p)).slice(0, 200);
  if (orphans.length) {
    const sb = coreClient(); const free: string[] = [];
    for (const p of orphans) {
      const [{ count: a }, { count: c }] = await Promise.all([
        sb.from("papers").select("id", { count: "exact", head: true }).eq("file_path", p),
        sb.from("crawl_items").select("id", { count: "exact", head: true }).eq("file_path", p),
      ]);
      if (a || c) kept.push(p); else free.push(p);
    }
    if (free.length) {
      const { data, error } = await sb.storage.from("papers").remove(free);
      if (error) return NextResponse.json({ deleted: paths.length, error: error.message }, { status: 500 });
      orphansDeleted = data?.length || 0;
    }
  }
  return NextResponse.json({ deleted: paths.length, orphansDeleted, kept });
}
