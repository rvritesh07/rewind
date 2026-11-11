import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { adminClient } from "@/lib/supabaseAdmin";
import { fixMissingFigures, recheckReview, runCrawl } from "@/lib/crawler/run";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// "Run now" from the admin panel. The caller must be a signed-in admin.
// Uses the service key when it is set; otherwise it runs with the admin's own session (admins can write everything the crawler needs).
export async function POST(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return new NextResponse("Unauthorized", { status: 401 });
  const userClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` }, fetch: (i: RequestInfo | URL, init?: RequestInit) => fetch(i, { ...init, cache: "no-store" }) },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: ok } = await userClient.rpc("is_admin");
  if (!ok) return new NextResponse("Forbidden", { status: 403 });
  const body = await req.json().catch(() => ({}));
  const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? adminClient() : userClient;
  if (body.action === "recheck") { try {
    const figures = await fixMissingFigures(db, { limit: 4, deadline: Date.now() + 40_000 }); // a few diagram fixes per tap (each reads pages with the AI)
    return NextResponse.json({ ...(await recheckReview(db, { limit: 200 })), figures });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); } }
  try { return NextResponse.json(await runCrawl(process.env.SUPABASE_SERVICE_ROLE_KEY ? adminClient() : userClient, { sourceId: body.sourceId || undefined, budgetMs: 50_000, discover: body.discover !== false })); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}
