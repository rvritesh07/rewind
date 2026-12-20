import { NextResponse } from "next/server";
import { runDigest } from "@/lib/digest";
import { isSyncKey } from "@/lib/d1";

// Called once a day by the Cloudflare data service (its cron): the day's notification, and on Sundays the week's email.
// Both only reach students who have something new for a course they follow, so a quiet day sends nothing at all.
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function POST(req: Request) {
  if (!await isSyncKey(req.headers.get("x-sync-key"))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try { return NextResponse.json(await runDigest()); }
  catch (e) { console.error("digest", (e as Error).message); return NextResponse.json({ error: "failed" }, { status: 500 }); }
}
