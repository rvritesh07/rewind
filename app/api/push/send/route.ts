import { NextResponse } from "next/server";
import { addNotice, pushKeys } from "@/lib/pushServer";

// Called by the database when a student's paper is published or rejected after review (notify_* triggers):
// sends the phone notification only (no in-app pop-up for these), recorded on Cloudflare D1.
export const dynamic = "force-dynamic";
const KINDS = new Set(["published", "duplicate", "improved", "rejected"]);
const ID = /^[0-9a-f-]{36}$/;
export async function POST(req: Request) {
  const k = await pushKeys().catch(() => null);
  if (!k || req.headers.get("x-push-key") !== k.hook_key) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { notice: n } = (await req.json().catch(() => ({}))) as { notice?: { user_id?: string; kind?: string; paper_id?: string | null; title?: string | null; detail?: string | null } };
  if (!n || !ID.test(String(n.user_id)) || !KINDS.has(String(n.kind)) || (n.paper_id && !ID.test(n.paper_id))) return NextResponse.json({ error: "bad notice" }, { status: 400 });
  try { return NextResponse.json({ id: await addNotice({ user_id: n.user_id!, kind: n.kind!, paper_id: n.paper_id || null, title: n.title ? String(n.title).slice(0, 200) : null, detail: n.detail ? String(n.detail).slice(0, 300) : null }, false) }); }
  catch (e) { console.error("push send", (e as Error).message); return NextResponse.json({ error: "failed" }, { status: 500 }); }
}
