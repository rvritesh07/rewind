import { NextResponse } from "next/server";
import { isR2, r2Delete } from "@/lib/r2";
import { isFull, requestRole } from "@/lib/storageAuth";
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
  const orphansDeleted = 0, kept: string[] = []; // the old Supabase file folder is empty now; nothing else to clear
  return NextResponse.json({ deleted: paths.length, orphansDeleted, kept });
}
