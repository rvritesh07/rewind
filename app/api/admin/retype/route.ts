import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { adminClient } from "@/lib/supabaseAdmin";
import { imagesRetype } from "@/lib/crawler/imagedoc";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // the AI reader needs a while for a 30-page scan

// Retype a paper from page images already copied into temporary storage (see relay-imgstage). Signed-in admins only.
export async function POST(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return new NextResponse("Unauthorized", { status: 401 });
  const userClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: ok } = await userClient.rpc("is_admin");
  if (!ok) return new NextResponse("Forbidden", { status: 403 });
  const b = await req.json().catch(() => ({}));
  const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? adminClient() : userClient;
  try {
    return NextResponse.json(await imagesRetype(db, { chunk: Number(b.chunk) || undefined, staged: { job: String(b.staged?.job || ""), count: Number(b.staged?.count) }, subject_id: String(b.subject_id || ""), year: Number(b.year), variant: String(b.variant || "Main exam"), sourceUrl: String(b.sourceUrl || ""), sourceName: String(b.sourceName || "") }));
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
}
