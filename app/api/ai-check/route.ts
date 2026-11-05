import { NextResponse } from "next/server";
import { aiCheck } from "@/lib/rebuild/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Open /api/ai-check in a browser to see whether the AI paper reader works. Never shows the key.
export async function GET(req: Request) {
  const u = new URL(req.url); const model = u.searchParams.get("model") || undefined;
  return NextResponse.json(await aiCheck({ model: model && /^[\w.-]{3,60}$/.test(model) ? model : undefined, long: u.searchParams.has("long") }), { headers: { "cache-control": "no-store" } });
}
