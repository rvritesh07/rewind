import { NextResponse } from "next/server";
import { userOf } from "@/lib/aiServer";
import { roleOfId } from "@/lib/roles";
import { teamCookie, teamCookieOff } from "@/lib/teamPass";
import { rateHit } from "@/lib/limits";

// POST (signed in) — a team member gets the cookie that shows /admin (lib/teamPass); anyone else gets a plain 404.
// DELETE — signing out of the admin pages takes it away.
export const dynamic = "force-dynamic";
const none = () => new NextResponse("Not found", { status: 404, headers: { "cache-control": "no-store" } });
export async function POST(req: Request) {
  const uid = await userOf(req); if (!uid) return none();
  if (!(await rateHit([`team-pass:${uid}`], 3600, 30).catch(() => false))) return none();
  if (!(await roleOfId(uid))) return none();
  return new NextResponse(null, { status: 204, headers: { "set-cookie": await teamCookie(uid), "cache-control": "no-store" } });
}
export async function DELETE() {
  return new NextResponse(null, { status: 204, headers: { "set-cookie": teamCookieOff, "cache-control": "no-store" } });
}
