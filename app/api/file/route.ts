import { NextResponse } from "next/server";
import { isR2, r2On, r2Signed } from "@/lib/r2";
import { downloadLimit } from "@/lib/rateLimit";
import { coreClient } from "@/lib/coreDb";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
// Opens a paper PDF stored on R2 through a short-lived signed link (the bucket itself stays private).
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams.get("p") || "";
  if (!isR2(p) || p.includes("..") || !r2On()) return new NextResponse("Not found", { status: 404 });
  // Only files of published papers. Everything else (crawler finds, uploads under review) stays private.
  let { data: ok, error } = await coreClient().from("papers").select("id").eq("file_path", p).eq("published", true).limit(1).maybeSingle();
  if (error) { const old = db(); if (old) ok = (await old.from("papers").select("id").eq("file_path", p).eq("published", true).limit(1).maybeSingle()).data; } // D1 can't answer: the old copy
  if (!ok) return new NextResponse("Not found", { status: 404 });
  const slow = await downloadLimit(req); if (slow) return slow;
  const res = NextResponse.redirect(await r2Signed(p, { expires: 300 }), 302);
  res.headers.set("cache-control", "private, no-store");
  return res;
}
