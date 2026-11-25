import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { d1All, d1Run, marks } from "@/lib/d1";

// A signed-in student's unseen upload pop-ups (kept on Cloudflare D1), and marking them seen.
export const dynamic = "force-dynamic";
async function who(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""); if (!token) return null;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await sb.auth.getUser(token); return data.user?.id || null;
}
const H = { "cache-control": "no-store" };
export async function GET(req: Request) {
  const uid = await who(req); if (!uid) return NextResponse.json({ list: [] }, { status: 401, headers: H });
  const list = await d1All("SELECT id, kind, paper_id, title, detail, created_at FROM upload_notices WHERE user_id = ? AND seen_at IS NULL ORDER BY created_at LIMIT 20", [uid]).catch(() => []);
  return NextResponse.json({ list }, { headers: H });
}
export async function POST(req: Request) {
  const uid = await who(req); if (!uid) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { ids } = (await req.json().catch(() => ({}))) as { ids?: string[] };
  const ok = (ids || []).filter((x) => /^[0-9a-f-]{36}$/.test(String(x))).slice(0, 50);
  if (ok.length) await d1Run(`UPDATE upload_notices SET seen_at = ? WHERE user_id = ? AND id IN (${marks(ok)})`, [new Date().toISOString(), uid, ...ok]);
  return NextResponse.json({ ok: true });
}
