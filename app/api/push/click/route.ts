import { NextResponse } from "next/server";
import { d1Run } from "@/lib/d1";

// A student tapped an announcement (sent by the service worker). Counts toward "opened".
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const { aid } = (await req.json().catch(() => ({}))) as { aid?: string };
  if (aid && /^[0-9a-f-]{36}$/.test(aid)) await d1Run("UPDATE announcements SET opened = opened + 1 WHERE id = ? AND status = 'sent'", [aid]).catch(() => {});
  return new NextResponse(null, { status: 204 });
}
