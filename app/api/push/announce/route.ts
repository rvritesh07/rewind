import { NextResponse } from "next/server";
import { pushKeys, sendDue } from "@/lib/pushServer";
import { isSyncKey } from "@/lib/d1";

// Called every 5 minutes by the Cloudflare data service (its cron) when a scheduled announcement is due.
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function POST(req: Request) {
  const k = await pushKeys().catch(() => null);
  const ok = (k && req.headers.get("x-push-key") === k.hook_key) || await isSyncKey(req.headers.get("x-sync-key"));
  if (!ok) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json({ sent: await sendDue() });
}
