import { NextResponse } from "next/server";
import { isAdminRole, who } from "@/lib/whoServer";
import { d1All, d1Run, uuid } from "@/lib/d1";
import { announceImageCol, audienceUsers, NOTIFY_IMAGE, sendAnnouncement, type Audience } from "@/lib/pushServer";

// Admin → "Notifications": count an audience, send a test, send now or schedule.
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });

async function admin(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const w = await who(req, true); return isAdminRole(w) ? w!.uid : null;
}

// the history list
export async function GET(req: Request) {
  if (!(await admin(req))) return bad("Admins only.", 403);
  const rows = await d1All("SELECT id, title, body, url, audience_label, status, send_at, sent_at, reached, delivered, skipped, opened FROM announcements ORDER BY created_at DESC LIMIT 30");
  return NextResponse.json({ list: rows }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const me = await admin(req);
  if (!me) return bad("Admins only.", 403);
  const b = (await req.json().catch(() => ({}))) as { action?: string; audience?: Audience; label?: string; title?: string; body?: string; url?: string; image?: string; at?: string; id?: string };
  const aud: Audience = { type: (["all", "body", "program", "me"] as const).find((t) => t === b.audience?.type) || "all", ...(b.audience?.id && /^[0-9a-f-]{36}$/.test(b.audience.id) ? { id: b.audience.id } : {}) };
  if ((aud.type === "body" || aud.type === "program") && !aud.id) return bad("Pick who it's for.");

  if (b.action === "count") return NextResponse.json({ count: (await audienceUsers(aud, me)).length });

  if (b.action === "cancel") {
    try { await d1Run("UPDATE announcements SET status = 'cancelled' WHERE id = ? AND status = 'scheduled'", [String(b.id)]); return NextResponse.json({ ok: true }); }
    catch (e) { return bad((e as Error).message, 500); }
  }

  if (b.action === "test" || b.action === "send" || b.action === "schedule") {
    const title = String(b.title || "").trim().slice(0, 60), body = String(b.body || "").trim().slice(0, 140);
    let url = String(b.url || "/").trim() || "/";
    try { const x = new URL(url, "https://x.invalid"); if (x.host !== "x.invalid" && !/rewind/i.test(x.host)) return bad("Links must open a page on Rewind."); url = x.pathname + x.search; } catch { return bad("That link doesn't look right."); }
    if (!title || !body) return bad("Write a title and a message.");
    const image = b.image ? String(b.image) : null;
    if (image && !NOTIFY_IMAGE.test(image)) return bad("That picture didn't upload properly. Add it again.");
    const test = b.action === "test";
    const at = b.action === "schedule" ? new Date(String(b.at)) : new Date();
    if (b.action === "schedule" && (isNaN(+at) || +at < Date.now() - 60_000)) return bad("Pick a time in the future.");
    const a = { id: uuid() };
    try {
      if (image) await announceImageCol();
      await d1Run("INSERT INTO announcements (id, created_by, title, body, url, audience, audience_label, status, send_at" + (image ? ", image" : "") + ") VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled', ?" + (image ? ", ?" : "") + ")",
        [a.id, me, title, body, url, JSON.stringify(test ? { type: "me" } : aud), test ? "Test — only you" : String(b.label || "Everyone").slice(0, 120), at.toISOString(), ...(image ? [image] : [])]);
    } catch (e) { return bad((e as Error).message, 500); }
    if (b.action === "schedule") return NextResponse.json({ ok: true, scheduled: at.toISOString() });
    const r = await sendAnnouncement(a.id);
    if (test) await d1Run("DELETE FROM announcements WHERE id = ?", [a.id]).catch(() => {}); // tests aren't kept in the history
    return NextResponse.json(r);
  }
  return bad("Unknown action");
}
