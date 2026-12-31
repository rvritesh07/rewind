import { after, NextResponse } from "next/server";
import { claimsOf, findById, tooMany } from "@/lib/auth";
import { sendEmail } from "@/lib/mail";
import { contactNote, supportReply } from "@/lib/emailTemplates";
import { SITE } from "@/lib/site";

// Contact → "Write to us": a signed-in student's message goes to our inbox, with their address as the reply-to, and they
// get a note that it arrived. Only to their own confirmed address, so this can't be used to email anyone else.
export const dynamic = "force-dynamic";
const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });
export async function POST(req: Request) {
  const c = await claimsOf(req); if (!c) return bad("Sign in first.", 401);
  const b = (await req.json().catch(() => ({}))) as { body?: unknown };
  const body = (typeof b.body === "string" ? b.body : "").trim().slice(0, 3000); if (body.length < 5) return bad("Write a little more.");
  const u = await findById(c.sub); if (!u?.email_confirmed_at) return bad("Confirm your email first.", 403);
  if (await tooMany([`ct:u:${u.id}`], 5)) return bad("That's a lot of messages. Try again in an hour.", 429);
  try { await sendEmail(SITE.support, contactNote({ name: u.full_name, body }), false, u.email); }
  catch { return bad(`We couldn't send it. Please email ${SITE.support} instead.`, 503); }
  after(() => sendEmail(u.email, supportReply()).catch((e) => console.error("mail", (e as Error).message)));
  return NextResponse.json({ ok: true });
}
