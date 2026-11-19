import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabaseAdmin";

// The universities and boards a student can pick from on the upload page (public names only).
export const dynamic = "force-dynamic";
export async function GET() {
  const { data } = await adminClient().from("bodies").select("id,name,short_name,category_id").eq("active", true).order("name");
  return NextResponse.json({ bodies: data || [] }, { headers: { "cache-control": "public, max-age=600, s-maxage=600" } });
}
