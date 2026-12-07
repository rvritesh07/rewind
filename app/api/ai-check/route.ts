import { NextResponse } from "next/server";
import { aiCheck } from "@/lib/rebuild/ai";
import { isAdminRequest } from "@/lib/storageAuth";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Whether the AI paper reader works (admins and server jobs only: each call is a paid AI call). Never shows the key.
export async function GET(req: Request) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const u = new URL(req.url); const model = u.searchParams.get("model") || undefined;
  return NextResponse.json(await aiCheck({ model: model && /^[\w.-]{3,60}$/.test(model) ? model : undefined, long: u.searchParams.has("long") }), { headers: { "cache-control": "no-store" } });
}
