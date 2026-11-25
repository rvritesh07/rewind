import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { adminClient } from "@/lib/supabaseAdmin";
import { d1Batch } from "@/lib/d1";

// Deletes the signed-in student's account (their saved list goes with it; papers they shared stay, without their name).
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data, error } = await anon.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = adminClient();
  const { data: isAdmin } = await admin.from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (isAdmin) return NextResponse.json({ error: "Admin accounts can't be deleted from here." }, { status: 403 });
  const del = await admin.auth.admin.deleteUser(data.user.id);
  if (!del.error) await d1Batch([...["upload_notices", "push_subs", "announcement_log", "saved_papers"].map((t) => ({ sql: `DELETE FROM ${t} WHERE user_id = ?`, params: [data.user.id] })),
    { sql: "UPDATE paper_requests SET user_id = NULL WHERE user_id = ?", params: [data.user.id] },
    { sql: "UPDATE papers SET uploaded_by = NULL WHERE uploaded_by = ?", params: [data.user.id] }, { sql: "UPDATE crawl_items SET uploaded_by = NULL WHERE uploaded_by = ?", params: [data.user.id] }]).catch(() => {}); // what D1 keeps for them
  if (del.error) return NextResponse.json({ error: del.error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
