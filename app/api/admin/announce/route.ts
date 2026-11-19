import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { adminClient } from "@/lib/supabaseAdmin";
import { audienceUsers, sendAnnouncement, type Audience } from "@/lib/pushServer";

// Admin → "Notifications": count an audience, send a test, send now or schedule.
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });

export async function POST(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return bad("Please sign in.", 401);
  const uc = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  const [{ data: u }, { data: ok }] = await Promise.all([uc.auth.getUser(token), uc.rpc("is_admin")]);
  if (!u?.user || !ok) return bad("Admins only.", 403);
  const me = u.user.id;
  const b = (await req.json().catch(() => ({}))) as { action?: string; audience?: Audience; label?: string; title?: string; body?: string; url?: string; at?: string; id?: string };
  const aud: Audience = { type: (["all", "body", "program", "me"] as const).find((t) => t === b.audience?.type) || "all", ...(b.audience?.id && /^[0-9a-f-]{36}$/.test(b.audience.id) ? { id: b.audience.id } : {}) };
  if ((aud.type === "body" || aud.type === "program") && !aud.id) return bad("Pick who it's for.");

  if (b.action === "count") return NextResponse.json({ count: (await audienceUsers(aud, me)).length });

  if (b.action === "cancel") {
    const { error } = await adminClient().from("announcements").update({ status: "cancelled" }).eq("id", String(b.id)).eq("status", "scheduled");
    return error ? bad(error.message, 500) : NextResponse.json({ ok: true });
  }

  if (b.action === "test" || b.action === "send" || b.action === "schedule") {
    const title = String(b.title || "").trim().slice(0, 60), body = String(b.body || "").trim().slice(0, 140);
    let url = String(b.url || "/").trim() || "/";
    try { const x = new URL(url, "https://x.invalid"); if (x.host !== "x.invalid" && !/rewind/i.test(x.host)) return bad("Links must open a page on Rewind."); url = x.pathname + x.search; } catch { return bad("That link doesn't look right."); }
    if (!title || !body) return bad("Write a title and a message.");
    const test = b.action === "test";
    const at = b.action === "schedule" ? new Date(String(b.at)) : new Date();
    if (b.action === "schedule" && (isNaN(+at) || +at < Date.now() - 60_000)) return bad("Pick a time in the future.");
    const { data: a, error } = await adminClient().from("announcements").insert({
      created_by: me, title, body, url, audience: test ? { type: "me" } : aud, audience_label: test ? "Test — only you" : String(b.label || "Everyone").slice(0, 120),
      status: "scheduled", send_at: at.toISOString(),
    }).select("id").single();
    if (error) return bad(error.message, 500);
    if (b.action === "schedule") return NextResponse.json({ ok: true, scheduled: at.toISOString() });
    const r = await sendAnnouncement(a.id);
    if (test) await adminClient().from("announcements").delete().eq("id", a.id); // tests aren't kept in the history
    return NextResponse.json(r);
  }
  return bad("Unknown action");
}
