import { NextResponse } from "next/server";
import { isR2, r2On, r2Signed } from "@/lib/r2";
import { downloadLimit, needsCheck } from "@/lib/rateLimit";
import { coreClient } from "@/lib/coreDb";

export const dynamic = "force-dynamic";
// Opens a paper PDF stored on R2 through a short-lived signed link (the bucket itself stays private).
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams.get("p") || "";
  if (!isR2(p) || p.includes("..") || !r2On()) return new NextResponse("Not found", { status: 404 });
  // Only files of published papers. Everything else (crawler finds, uploads under review) stays private.
  const { data: ok, error } = await coreClient().from("papers").select("id").eq("file_path", p).eq("published", true).limit(1).maybeSingle();
  if (error) return new NextResponse("Rewind is busy for a moment. Please try again.", { status: 503, headers: { "retry-after": "30" } });
  if (!ok) return new NextResponse("Not found", { status: 404 });
  // 403: the page then runs the quick check and asks again (components/PdfPages)
  if (await needsCheck(req)) return new NextResponse("Please complete the quick check and try again.", { status: 403, headers: { "cache-control": "no-store" } });
  const slow = await downloadLimit(req); if (slow) return slow;
  const res = NextResponse.redirect(await r2Signed(p, { expires: 300 }), 302);
  res.headers.set("cache-control", "private, no-store");
  return res;
}
