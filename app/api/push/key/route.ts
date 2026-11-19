import { NextResponse } from "next/server";
import { pushKeys } from "@/lib/pushServer";

// The public half of the notification key (safe to share — browsers need it to subscribe).
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try { const k = await pushKeys(new URL(req.url).origin); return NextResponse.json({ key: k.public_key }, { headers: { "cache-control": "public, max-age=3600" } }); }
  catch { return NextResponse.json({ error: "unavailable" }, { status: 503 }); }
}
