import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabaseAdmin";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "") || null;
const ipOf = (req: Request) => req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

// "Request a paper". Only reachable by browsers that passed Turnstile (see middleware); limited to 10 an hour per IP.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.company) return NextResponse.json({ ok: true }); // honeypot filled in: a bot. Pretend it worked.
  const body = s(b.body, 120), subject = s(b.subject, 120);
  if (!body || !subject) return NextResponse.json({ error: "Missing board or subject" }, { status: 400 });
  const sb = adminClient();
  const { data: allowed } = await sb.rpc("rate_hit", { p_keys: [`rq:ip:${ipOf(req)}`], p_window_s: 3600, p_max: 10 });
  if (allowed === false) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  let user_id: string | null = null; // link the request to the student when signed in
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (token) { const u = await createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } }).auth.getUser(token); user_id = u.data.user?.id || null; }
  const { error } = await sb.from("paper_requests").insert({ body, subject, course: s(b.course, 80), semester: s(b.semester, 40), year: s(b.year, 20), note: s(b.note, 500), status: "open", ...(user_id ? { user_id } : {}) });
  if (error) return NextResponse.json({ error: "Could not save" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
