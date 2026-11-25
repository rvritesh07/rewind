import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabaseAdmin";
import { coreClient } from "@/lib/coreDb";

// The universities and boards a student can pick from on the upload page (public names only).
// Read in pages: the database hands out at most 1000 rows per read, and there are more universities than that.
export const dynamic = "force-dynamic";
export async function GET() {
  const sb = coreClient(); const all: unknown[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    const { data } = await sb.from("bodies").select("id,name,short_name,category_id").eq("active", true).order("name").order("id").range(from, from + 999);
    all.push(...(data || [])); if (!data || data.length < 1000) break;
  }
  return NextResponse.json({ bodies: all }, { headers: { "cache-control": "public, max-age=600, s-maxage=600" } });
}
