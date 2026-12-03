import { deleteAccount } from "@/lib/accounts";
import { NextResponse } from "next/server";
import { claimsOf } from "@/lib/auth";
import { isAdminUser } from "@/lib/people";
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
  // one batch, all or nothing: the account and everything kept for it go together (lib/accounts). Papers they shared
  // stay on Rewind without their name.
  try {
    await deleteAccount(data.user.id);
  } catch (e) { return NextResponse.json({ error: publicError(e as Error, "account delete") }, { status: 503 }); }
  return NextResponse.json({ ok: true });
}
