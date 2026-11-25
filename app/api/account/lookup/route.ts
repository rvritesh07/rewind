import { NextResponse } from "next/server";
import { findByEmail, tooMany } from "@/lib/auth";

// Sign-in page, step 1: after the email, show the right next step — password, "use Google", or "create your account".
// Only says which way an email signs in (no name, nothing else), and a single network can ask 30 times an hour.
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const { email } = (await req.json().catch(() => ({}))) as { email?: string };
  const em = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) || em.length > 200) return NextResponse.json({ error: "email" }, { status: 400 });
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  if (await tooMany([`lookup:ip:${ip}`], 30)) return NextResponse.json({ error: "rate" }, { status: 429 });
  try {
    const u = await findByEmail(em);
    return NextResponse.json({ exists: !!u, password: !!u?.password_hash, google: !!u?.google_sub }, { headers: { "cache-control": "no-store" } });
  } catch { return NextResponse.json({ error: "busy" }, { status: 503 }); }
}
