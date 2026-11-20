import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabaseAdmin";

// Sign-in page, step 1: after the email, show the right next step — password, "use Google", or "create your account".
// Only says which way an email signs in (no name, nothing else), and a single network can ask 30 times in 10 minutes.
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const { email } = (await req.json().catch(() => ({}))) as { email?: string };
  const em = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) || em.length > 200) return NextResponse.json({ error: "email" }, { status: 400 });
  const sb = adminClient();
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const { data: ok } = await sb.rpc("rate_hit", { p_keys: [`lookup:ip:${ip}`], p_window_s: 600, p_max: 30 });
  if (ok === false) return NextResponse.json({ error: "rate" }, { status: 429 });
  const { data, error } = await sb.rpc("account_methods", { p_email: em });
  if (error) return NextResponse.json({ error: "busy" }, { status: 503 });
  return NextResponse.json(data, { headers: { "cache-control": "no-store" } });
}
