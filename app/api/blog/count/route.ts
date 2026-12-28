import { NextResponse } from "next/server";
import { claimsOf } from "@/lib/auth";
import { clap, countOne, isOut } from "@/lib/blog";
import { ipOf } from "@/lib/human";
import { rateHit } from "@/lib/limits";

// What readers do with an article: opened it, read it, shared it, clapped for it (components/blog/Tools). Open to
// everyone; a reader is their account, or a random id their browser keeps. Nothing about them is stored with it.
export const dynamic = "force-dynamic";
const no = (s: number) => new NextResponse(null, { status: s });
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { slug?: string; what?: string; n?: number; who?: string }; const slug = String(b.slug || "");
  if (!["views", "reads", "shares", "claps"].includes(b.what || "")) return no(400);
  if (!(await rateHit([`blog:${ipOf(req)}`], 3600, 200).catch(() => true))) return no(429); // a school's shared network still gets through
  if (!(await isOut(slug))) return no(404);
  if (b.what !== "claps") { await countOne(slug, b.what as "views" | "reads" | "shares"); return no(204); }
  const who = (await claimsOf(req))?.sub || (/^[0-9a-f-]{36}$/.test(String(b.who)) ? `d:${b.who}` : ""); if (!who) return no(400);
  return NextResponse.json({ claps: await clap(slug, who, Number(b.n)) }, { headers: { "cache-control": "no-store" } });
}
