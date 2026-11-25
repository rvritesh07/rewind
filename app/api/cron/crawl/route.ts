import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabaseAdmin";
import { coreClient } from "@/lib/coreDb";
import { runCrawl } from "@/lib/crawler/run";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Called by Vercel Cron (sends "Authorization: Bearer <CRON_SECRET>").
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  try { return NextResponse.json(await runCrawl(coreClient(), { budgetMs: 50_000 })); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}
