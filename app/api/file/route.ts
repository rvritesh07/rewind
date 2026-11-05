import { NextResponse } from "next/server";
import { isR2, r2On, r2Signed } from "@/lib/r2";

export const dynamic = "force-dynamic";
// Opens a paper PDF stored on R2 through a short-lived signed link (the bucket itself stays private).
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams.get("p") || "";
  if (!isR2(p) || p.includes("..") || !r2On()) return new NextResponse("Not found", { status: 404 });
  const res = NextResponse.redirect(await r2Signed(p, { expires: 3600 }), 302);
  res.headers.set("cache-control", "private, max-age=1800");
  return res;
}
