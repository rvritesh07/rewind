import { NextResponse } from "next/server";
import { d1All, d1Batch, marks } from "@/lib/d1";
import { who } from "@/lib/whoServer";
import { publicError } from "@/lib/publicError";

// A signed-in student's saved papers, kept on Cloudflare D1.
// POST { merge: [ids] } → adds this device's saves (published papers only) and returns the whole list, newest first.
// POST { id, on } → saves (on: true) or removes one paper.
export const dynamic = "force-dynamic";
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function POST(req: Request) {
  const w = await who(req); if (!w) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { merge?: string[]; id?: string; on?: boolean };
  try {
    if (b.id !== undefined) {
      if (!ID.test(String(b.id))) return NextResponse.json({ error: "Bad paper" }, { status: 400 });
      await d1Batch([b.on ? { sql: "INSERT INTO saved_papers (user_id, paper_id) SELECT ?, id FROM papers WHERE id = ? ON CONFLICT DO NOTHING", params: [w.uid, b.id] }
        : { sql: "DELETE FROM saved_papers WHERE user_id = ? AND paper_id = ?", params: [w.uid, b.id] }]);
      return NextResponse.json({ ok: true });
    }
    const add = (b.merge || []).filter((x) => ID.test(String(x))).slice(0, 300);
    const stmts = [];
    for (let i = 0; i < add.length; i += 90) stmts.push({ sql: `INSERT INTO saved_papers (user_id, paper_id) SELECT ?, id FROM papers WHERE published AND id IN (${marks(add.slice(i, i + 90))}) ON CONFLICT DO NOTHING`, params: [w.uid, ...add.slice(i, i + 90)] });
    if (stmts.length) await d1Batch(stmts);
    const rows = await d1All<{ paper_id: string }>("SELECT s.paper_id FROM saved_papers s JOIN papers p ON p.id = s.paper_id WHERE s.user_id = ? AND p.published ORDER BY s.created_at DESC", [w.uid]);
    return NextResponse.json({ ids: rows.map((r) => r.paper_id) }, { headers: { "cache-control": "no-store" } });
  } catch (e) { return NextResponse.json({ error: publicError(e, "saved") }, { status: 503 }); }
}
