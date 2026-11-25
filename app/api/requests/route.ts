import { NextResponse } from "next/server";
import { d1All, d1One, d1Run, marks } from "@/lib/d1";
import { isStaff, who } from "@/lib/whoServer";

// "Request a paper" records (Cloudflare D1). New requests come in through /api/request.
// GET            → the signed-in student's own requests
// GET ?all=1     → every request (team only); GET ?open=1 → how many are still open (team only)
// PATCH {ids, status} → mark requests (team only)
export const dynamic = "force-dynamic";
const H = { "cache-control": "no-store" };
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams; const team = sp.has("all") || sp.has("open");
  const w = await who(req, team); if (!w) return NextResponse.json({ list: [] }, { status: 401, headers: H });
  if (team) {
    if (!isStaff(w)) return NextResponse.json({ error: "Team only" }, { status: 403, headers: H });
    if (sp.has("open")) return NextResponse.json({ count: (await d1One<{ n: number }>("SELECT COUNT(*) n FROM paper_requests WHERE status = 'open'"))?.n || 0 }, { headers: H });
    return NextResponse.json({ list: await d1All("SELECT * FROM paper_requests ORDER BY created_at DESC LIMIT 500") }, { headers: H });
  }
  const list = await d1All("SELECT id, created_at, body, course, subject, year, status FROM paper_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", [w.uid]).catch(() => []);
  return NextResponse.json({ list }, { headers: H });
}
export async function PATCH(req: Request) {
  const w = await who(req, true); if (!isStaff(w)) return NextResponse.json({ error: "Team only" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { ids?: string[]; status?: string };
  const ids = (b.ids || []).filter((x) => /^[0-9a-f-]{36}$/.test(String(x))).slice(0, 90); const st = String(b.status || "");
  if (!ids.length || !/^[a-z_]{2,20}$/.test(st)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  await d1Run(`UPDATE paper_requests SET status = ? WHERE id IN (${marks(ids)})`, [st, ...ids]);
  return NextResponse.json({ ok: true });
}
