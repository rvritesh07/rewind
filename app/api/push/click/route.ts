import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabaseAdmin";

// A student tapped an announcement (sent by the service worker). Counts toward "opened".
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const { aid } = (await req.json().catch(() => ({}))) as { aid?: string };
  if (aid && /^[0-9a-f-]{36}$/.test(aid)) await adminClient().rpc("announcement_opened", { aid });
  return new NextResponse(null, { status: 204 });
}
