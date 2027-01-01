import { after, NextResponse } from "next/server";
import { rateHit } from "@/lib/limits";
import { claimsOf } from "@/lib/auth";
import { d1Run, uuid } from "@/lib/d1";
import { ipOf } from "@/lib/human";
import { mailUser, once } from "@/lib/mail";
import { requestReceived } from "@/lib/emailTemplates";

export const dynamic = "force-dynamic";
const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "") || null;

// "Request a paper". Only reachable by browsers that passed Turnstile (see middleware); limited to 10 an hour per IP.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.company) return NextResponse.json({ ok: true }); // honeypot filled in: a bot. Pretend it worked.
  const body = s(b.body, 120), subject = s(b.subject, 120);
  if (!body || !subject) return NextResponse.json({ error: "Missing board or subject" }, { status: 400 });
  const allowed = await rateHit([`rq:ip:${ipOf(req)}`], 3600, 10).catch(() => true);
  if (!allowed) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  let user_id: string | null = null; // link the request to the student when signed in
  user_id = (await claimsOf(req))?.sub || null;
  // kept on Cloudflare D1
  try { await d1Run("INSERT INTO paper_requests (id, user_id, body, course, semester, subject, year, note, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')", [uuid(), user_id, body, s(b.course, 80), s(b.semester, 40), subject, s(b.year, 20), s(b.note, 500)]); }
  catch { return NextResponse.json({ error: "Could not save" }, { status: 500 }); }
  // one email a day, however many they ask for
  if (user_id) after(async () => (await once(`asked-${new Date().toISOString().slice(0, 10)}`, user_id).catch(() => false)) && mailUser(user_id, (name) => requestReceived({ name, title: [`${subject}${b.year ? ` ${s(b.year, 20)}` : ""}`, body, s(b.course, 80)].filter(Boolean).join(" · ") })));
  return NextResponse.json({ ok: true });
}

