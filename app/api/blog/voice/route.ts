import { NextResponse } from "next/server";
import { isOut, voiceOf } from "@/lib/blog";
import { r2On, r2Signed } from "@/lib/r2";

// An article read aloud (components/blog/Tools). Sends the player on to the file itself, so jumping ahead works and the
// sound doesn't pass through our server.
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") || ""; const v = (await isOut(slug)) && r2On() ? await voiceOf(slug) : null;
  if (!v) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(await r2Signed(v.path, { expires: 6 * 3600 }), { status: 302, headers: { "cache-control": "no-store" } });
}
