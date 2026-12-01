import { NextResponse } from "next/server";
import { isSyncKey } from "@/lib/d1";
import { plusReminders } from "@/lib/plus";

// Once a day from GitHub Actions (plus-mail.yml, with the service key): Plus "3 days left" and "has ended" emails.
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!(await isSyncKey((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim()))) return new NextResponse("Unauthorized", { status: 401 });
  try { return NextResponse.json(await plusReminders()); }
  catch (e) { console.error("plus mail", (e as Error).message); return NextResponse.json({ error: "failed" }, { status: 500 }); }
}
