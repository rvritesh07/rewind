import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabaseAdmin";
import { d1Run } from "@/lib/d1";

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
  try { await d1Run("INSERT INTO push_subs (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth", [ep, u.user.id, p256dh, auth]); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  return NextResponse.json({ ok: true });
}

// This phone switched notifications off (Menu): forget its address. Only the endpoint is needed — it is the secret.
export async function DELETE(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { endpoint?: string };
  const ep = String(b.endpoint || ""); if (!/^https:\/\//.test(ep) || ep.length > 1000) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  await d1Run("DELETE FROM push_subs WHERE endpoint = ?", [ep]).catch(() => {});
  return NextResponse.json({ ok: true });
}
