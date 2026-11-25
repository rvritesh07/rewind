import { NextResponse } from "next/server";
import { claimsOf } from "@/lib/auth";
import { isAdminUser } from "@/lib/people";
import { createClient } from "@supabase/supabase-js";
import { adminClient } from "@/lib/supabaseAdmin";
import { d1Batch } from "@/lib/d1";

// Deletes the signed-in student's account (their saved list goes with it; papers they shared stay, without their name).
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const c = await claimsOf(req);
  if (!c) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const data = { user: { id: c.sub } };
  const isAdmin = await isAdminUser(data.user.id);
  if (isAdmin) return NextResponse.json({ error: "Admin accounts can't be deleted from here." }, { status: 403 });
  const del = { error: null as { message: string } | null };
  await d1Batch([{ sql: "DELETE FROM auth_links WHERE user_id = ?", params: [data.user.id] }, { sql: "DELETE FROM users WHERE id = ?", params: [data.user.id] }]).catch((e) => { del.error = { message: (e as Error).message }; });
  if (!del.error) await d1Batch([...["upload_notices", "push_subs", "announcement_log", "saved_papers"].map((t) => ({ sql: `DELETE FROM ${t} WHERE user_id = ?`, params: [data.user.id] })),
    { sql: "UPDATE paper_requests SET user_id = NULL WHERE user_id = ?", params: [data.user.id] },
    { sql: "UPDATE papers SET uploaded_by = NULL WHERE uploaded_by = ?", params: [data.user.id] }, { sql: "UPDATE crawl_items SET uploaded_by = NULL WHERE uploaded_by = ?", params: [data.user.id] }]).catch(() => {}); // what D1 keeps for them
  if (del.error) return NextResponse.json({ error: del.error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
