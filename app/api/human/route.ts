import { NextResponse } from "next/server";
import { HUMAN_COOKIE, HUMAN_FLAG, HUMAN_TTL, makePass, turnstileOn, verifyTurnstile } from "@/lib/human";

export const dynamic = "force-dynamic";
// Turnstile token in, signed "human" pass out (HttpOnly cookie, 12 hours).
export async function POST(req: Request) {
  if (!turnstileOn()) return NextResponse.json({ ok: true, off: true });
  const { token } = (await req.json().catch(() => ({}))) as { token?: string };
  if (!token) return NextResponse.json({ ok: false }, { status: 400 });
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const v = await verifyTurnstile(token, ip);
  if (!v.ok) return NextResponse.json({ ok: false, codes: v.codes }, { status: 403 });
  const res = NextResponse.json({ ok: true });
  const secure = new URL(req.url).protocol === "https:";
  res.cookies.set(HUMAN_COOKIE, await makePass(req.headers.get("user-agent") || ""), { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: HUMAN_TTL });
  res.cookies.set(HUMAN_FLAG, "1", { httpOnly: false, secure, sameSite: "lax", path: "/", maxAge: HUMAN_TTL - 600 });
  return res;
}
