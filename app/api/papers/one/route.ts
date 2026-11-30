import { NextResponse } from "next/server";
import { searchPapers } from "@/lib/data";
import { parseFilters } from "@/lib/util";

// The finder's last pick matches a single paper: its id, so the finder can open the paper itself (one step, the paper's
// own loading shape) instead of a list page that then jumps to the paper. Anything else: no id.
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const f = parseFilters(Object.fromEntries(new URL(req.url).searchParams));
  if (!f.subject || f.q) return NextResponse.json({});
  const { items, hasMore } = await searchPapers(f, 1, 2);
  return NextResponse.json(items.length === 1 && !hasMore ? { id: items[0].id } : {}, { headers: { "cache-control": "private, max-age=300" } });
}
