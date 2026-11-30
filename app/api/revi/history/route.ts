import { NextResponse } from "next/server";
import { d1All, d1Batch } from "@/lib/d1";
import { who } from "@/lib/whoServer";
import { publicError } from "@/lib/publicError";
import { REVI_HISTORY_TABLE } from "@/lib/reviHistory";

// Revi's "Recent": the papers a signed-in student used Revi on, newest first, on any device.
// GET → { items }; POST { kind, id, title, total, answered } → saves one; DELETE ?id= → removes one.
// Small on purpose: one row per student and paper (the answers themselves are already saved per paper).
export const dynamic = "force-dynamic";
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let ready = false;
const ensure = async () => { if (ready) return; await d1Batch([{ sql: REVI_HISTORY_TABLE }]); ready = true; };
const no = (status: number, msg: string) => NextResponse.json({ error: msg }, { status, headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const w = await who(req); if (!w) return no(401, "Please sign in.");
  try {
    await ensure();
    const items = await d1All("SELECT ref_id id, kind, title, total, answered, updated_at FROM revi_history WHERE user_id = ? ORDER BY updated_at DESC LIMIT 40", [w.uid]);
    return NextResponse.json({ items }, { headers: { "cache-control": "no-store" } });
  } catch (e) { return no(503, publicError(e, "revi history")); }
}
export async function POST(req: Request) {
  const w = await who(req); if (!w) return no(401, "Please sign in.");
  const b = (await req.json().catch(() => ({}))) as { kind?: string; id?: string; title?: string; total?: number; answered?: number };
  if (!ID.test(String(b.id)) || (b.kind !== "paper" && b.kind !== "upload")) return no(400, "Bad item");
  const title = String(b.title || "").replace(/\s+/g, " ").trim().slice(0, 140) || "Your paper";
  const n = (x: unknown) => Math.max(0, Math.min(500, Math.floor(Number(x) || 0)));
  try {
    await ensure();
    await d1Batch([{ sql: "INSERT INTO revi_history (user_id, ref_id, kind, title, total, answered) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, ref_id) DO UPDATE SET title = excluded.title, total = excluded.total, answered = MAX(revi_history.answered, excluded.answered), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')", params: [w.uid, b.id, b.kind, title, n(b.total), n(b.answered)] }]);
    return NextResponse.json({ ok: true });
  } catch (e) { return no(503, publicError(e, "revi history")); }
}
export async function DELETE(req: Request) {
  const w = await who(req); if (!w) return no(401, "Please sign in.");
  const id = new URL(req.url).searchParams.get("id") || ""; if (!ID.test(id)) return no(400, "Bad item");
  try { await ensure(); await d1Batch([{ sql: "DELETE FROM revi_history WHERE user_id = ? AND ref_id = ?", params: [w.uid, id] }]); return NextResponse.json({ ok: true }); }
  catch (e) { return no(503, publicError(e, "revi history")); }
}
