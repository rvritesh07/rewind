import { NextResponse } from "next/server";
import { pushKeys, sendNotice } from "@/lib/pushServer";

// Called by the database when a student gets a new upload notice (see the push_notice trigger).
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const k = await pushKeys().catch(() => null);
  if (!k || req.headers.get("x-push-key") !== k.hook_key) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  try { return NextResponse.json(await sendNotice(id)); }
  catch (e) { console.error("push send", (e as Error).message); return NextResponse.json({ error: "failed" }, { status: 500 }); }
}
