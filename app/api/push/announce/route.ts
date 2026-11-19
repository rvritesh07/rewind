import { NextResponse } from "next/server";
import { pushKeys, sendDue } from "@/lib/pushServer";

// Called every 5 minutes by the database (pg_cron) when a scheduled announcement is due.
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function POST(req: Request) {
  const k = await pushKeys().catch(() => null);
  if (!k || req.headers.get("x-push-key") !== k.hook_key) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json({ sent: await sendDue() });
}
