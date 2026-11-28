import { NextResponse } from "next/server";
import { getPaper } from "@/lib/data";
import { fileUrl } from "@/lib/supabase";
import { isR2, r2Signed } from "@/lib/r2";
import { firstPageThumb } from "@/lib/crawler/pdfsplit";

// A small picture of a published paper's first page, for the lists of papers. Drawn once, then kept by the CDN for a
// month (the file of a published paper doesn't change), so a list costs no drawing after the first visitor.
export const runtime = "nodejs";
export const maxDuration = 30;
const MAX = 30 * 1024 * 1024; // a bigger PDF isn't worth drawing just for a thumbnail
// a miss is kept only briefly: it may be a passing failure (database or storage busy), not a paper without a file
const none = (status: number) => new NextResponse(null, { status, headers: { "cache-control": "public, max-age=300, s-maxage=600" } });

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const v = new URL(req.url).searchParams.get("v"); const wide = v === "card2" || v === "card" || v === "wide"; // the top of the page, for list cards ("card": the 10:7 picture; a new name so phones drop the older, wider picture they kept)
  const p = await getPaper(params.id);
  if (!p?.file_path) return none(404);
  try {
    const url = isR2(p.file_path) ? await r2Signed(p.file_path, { expires: 120 }) : fileUrl(p.file_path);
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return none(404);
    if (Number(r.headers.get("content-length") || 0) > MAX) return none(404);
    const bytes = new Uint8Array(await r.arrayBuffer()); if (bytes.length > MAX) return none(404);
    const img = wide ? await firstPageThumb(bytes, 480, 0.7) : await firstPageThumb(bytes, 240);
    return new NextResponse(img, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400" } });
  } catch { return none(404); }
}
