import { NextResponse } from "next/server";
import { r2On, r2Signed } from "@/lib/r2";
import { NOTIFY_IMAGE } from "@/lib/pushServer";

// The picture of a phone notification: the phone fetches it when the notification arrives. Only r2/notify/<uuid>.jpg
// (pictures an admin added to an announcement, meant for everyone), through a short-lived signed link; the bucket stays private.
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams.get("p") || "";
  if (!NOTIFY_IMAGE.test(p) || !r2On()) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(await r2Signed(p, { expires: 3600 }), { status: 302, headers: { "cache-control": "public, max-age=600" } });
}
