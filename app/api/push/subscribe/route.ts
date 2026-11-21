import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabaseAdmin";

// A signed-in student's phone / browser allowed notifications: remember where to send them.
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const sb = adminClient();
  const { data: u } = token ? await sb.auth.getUser(token) : { data: null };
  if (!u?.user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  const ep = String(b.endpoint || ""), p256dh = String(b.keys?.p256dh || ""), auth = String(b.keys?.auth || "");
  if (!/^https:\/\//.test(ep) || ep.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) return NextResponse.json({ error: "Bad subscription" }, { status: 400 });
  const { error } = await sb.from("push_subs").upsert({ endpoint: ep, user_id: u.user.id, p256dh, auth }, { onConflict: "endpoint" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// This phone switched notifications off (Menu): forget its address. Only the endpoint is needed — it is the secret.
export async function DELETE(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { endpoint?: string };
  const ep = String(b.endpoint || ""); if (!/^https:\/\//.test(ep) || ep.length > 1000) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  await adminClient().from("push_subs").delete().eq("endpoint", ep);
  return NextResponse.json({ ok: true });
}
