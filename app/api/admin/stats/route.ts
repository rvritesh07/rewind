import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { isFullRole, isPaperTeam, personOf, roleOf } from "@/lib/roles";
import { getStats, homeNumbers, RANGES } from "@/lib/stats";
import { rateHit } from "@/lib/limits";

// GET ?home=1        what waits for a person, and today beside yesterday (the paper team gets only what waits)
// GET ?days=7|30|90  everything on the Analytics page, for the owner and admins; &fresh=1 works it out again
export const dynamic = "force-dynamic";
const H = { headers: { "cache-control": "no-store, private" } };
const no = () => NextResponse.json({ error: "not allowed" }, { status: 403 });
export async function GET(req: Request) {
  const me = await personOf(req), role = await roleOf(me), q = new URL(req.url).searchParams; if (!me || !role) return no();
  if (q.has("home")) return isPaperTeam(role) ? NextResponse.json(await homeNumbers(isFullRole(role)), H) : no();
  if (!isFullRole(role)) return no();
  const days = RANGES.find((d) => String(d) === q.get("days")) || 30;
  if (q.has("fresh") && (await rateHit([`stats:${me.id}`], 3600, 12).catch(() => false))) revalidateTag("stats");
  try { return NextResponse.json(await getStats(days), H); }
  catch (e) { console.error("stats", (e as Error).message); return NextResponse.json({ error: "Couldn't work out the numbers. Please try again." }, { status: 500 }); }
}
