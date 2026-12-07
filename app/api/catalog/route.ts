import { NextResponse } from "next/server";
import { getFacetsPacked } from "@/lib/data";

// The finder's catalog, packed (see lib/facetPack). It used to ride inside every page's HTML; now the page shows first
// and the finder fetches this once. Browsers and Cloudflare's edge keep it 5 minutes (the data itself is only re-read when the catalog changed — lib/data).
export const dynamic = "force-dynamic"; // cached by the CDN through the header below, and the data itself for 10 min (unstable_cache)
export async function GET() {
  const p = await getFacetsPacked();
  if (!p) return NextResponse.json({ error: "catalog unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
  return NextResponse.json(p, { headers: { "cache-control": "public, max-age=300, s-maxage=300, stale-while-revalidate=3600" } });
}
