import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { coreClient } from "@/lib/coreDb";

// The universities and boards a student can pick from on the upload page (public names only).
// Read in pages: the database hands out at most 1000 rows per read, and there are more universities than that.
// That is 1,400+ rows every time someone opens the upload page, so the whole list is kept for a day and the page
// is read from the cache instead of the database; a new board shows up on the next day's read.
const bodies = unstable_cache(async () => {
  const sb = coreClient(); const all: unknown[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    const { data } = await sb.from("bodies").select("id,name,short_name,category_id").eq("active", true).order("name").order("id").range(from, from + 999);
    all.push(...(data || [])); if (!data || data.length < 1000) break;
  }
  return all;
}, ["catalog-bodies-v1"], { revalidate: 86400, tags: ["catalog"] });

export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json({ bodies: await bodies() }, { headers: { "cache-control": "public, max-age=600, s-maxage=86400, stale-while-revalidate=86400" } });
}
