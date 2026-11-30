import { REVI_HISTORY_TABLE } from "@/lib/reviHistory";
import { NextResponse } from "next/server";
import { claimsOf } from "@/lib/auth";
import { isAdminUser } from "@/lib/people";
import { d1Batch } from "@/lib/d1";
import { publicError } from "@/lib/publicError";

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
  // one batch, all or nothing: the account and everything kept for it go together (it used to delete the account
  // first and the rest in a second step whose failure was ignored, which could leave saved papers or notification
  // subscriptions behind). Papers they shared stay on Rewind without their name.
  const id = data.user.id;
  try {
    await d1Batch([
      { sql: REVI_HISTORY_TABLE }, // so the delete below never fails on a database that has no Revi history yet
      ...["upload_notices", "push_subs", "announcement_log", "saved_papers", "auth_links", "revi_history"].map((t) => ({ sql: `DELETE FROM ${t} WHERE user_id = ?`, params: [id] })),
      { sql: "UPDATE paper_requests SET user_id = NULL WHERE user_id = ?", params: [id] },
      { sql: "UPDATE papers SET uploaded_by = NULL WHERE uploaded_by = ?", params: [id] },
      { sql: "UPDATE crawl_items SET uploaded_by = NULL WHERE uploaded_by = ?", params: [id] },
      { sql: "DELETE FROM users WHERE id = ?", params: [id] },
    ]);
  } catch (e) { return NextResponse.json({ error: publicError(e as Error, "account delete") }, { status: 503 }); }
  return NextResponse.json({ ok: true });
}
