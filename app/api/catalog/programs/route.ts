import { NextResponse } from "next/server";
import { coreClient } from "@/lib/coreDb";

// The courses / classes of one university or board, for the upload screen's "where does it belong?" question.
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const body = new URL(req.url).searchParams.get("body") || "";
  if (!/^[0-9a-f-]{36}$/.test(body)) return NextResponse.json({ programs: [] });
  const { data } = await coreClient().from("programs").select("id,name").eq("body_id", body).eq("active", true).order("name").limit(1000);
  return NextResponse.json({ programs: data || [] }, { headers: { "cache-control": "public, max-age=600, s-maxage=600" } });
}
