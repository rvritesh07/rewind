import { NextResponse } from "next/server";
import { d1All, d1Batch, withTable } from "@/lib/d1";
import { who } from "@/lib/whoServer";
import { publicError } from "@/lib/publicError";
import { REVI_HISTORY_TABLE } from "@/lib/reviHistory";

// Revi's "Recent": the papers a signed-in student used Revi on and the chats they had, newest first, on any device.
// GET → { items }; POST { kind, id, title, total, answered } → saves one; DELETE ?id= → removes one.
// Small on purpose: one row per student and paper or chat (paper answers are saved per paper, chats in revi_chat).
export const dynamic = "force-dynamic";
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const make = () => d1Batch([{ sql: REVI_HISTORY_TABLE }]); // only if the table is missing (withTable)
const no = (status: number, msg: string) => NextResponse.json({ error: msg }, { status, headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const w = await who(req); if (!w) return no(401, "Please sign in.");
  try {
    const items = await withTable(() => d1All("SELECT ref_id id, kind, title, total, answered, updated_at FROM revi_history WHERE user_id = ? ORDER BY updated_at DESC LIMIT 40", [w.uid]), make);
    return NextResponse.json({ items }, { headers: { "cache-control": "no-store" } });
  } catch (e) { return no(503, publicError(e, "revi history")); }
}
export async function POST(req: Request) {
  const w = await who(req); if (!w) return no(401, "Please sign in.");
  const b = (await req.json().catch(() => ({}))) as { kind?: string; id?: string; title?: string; total?: number; answered?: number };
  if (!ID.test(String(b.id)) || !["paper", "upload", "chat"].includes(String(b.kind))) return no(400, "Bad item");
  const title = String(b.title || "").replace(/\s+/g, " ").trim().slice(0, 140) || "Your paper";
  const n = (x: unknown) => Math.max(0, Math.min(500, Math.floor(Number(x) || 0)));
  try {
    await withTable(() => d1Batch([{ sql: "INSERT INTO revi_history (user_id, ref_id, kind, title, total, answered) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, ref_id) DO UPDATE SET title = excluded.title, total = excluded.total, answered = MAX(revi_history.answered, excluded.answered), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')", params: [w.uid, b.id, b.kind, title, n(b.total), n(b.answered)] }]), make);
    return NextResponse.json({ ok: true });
  } catch (e) { return no(503, publicError(e, "revi history")); }
}
export async function DELETE(req: Request) {
  const w = await who(req); if (!w) return no(401, "Please sign in.");
  const id = new URL(req.url).searchParams.get("id") || ""; if (!ID.test(id)) return no(400, "Bad item");
  // a chat lives in revi_chat too: removing it from Recent removes the conversation, or it would linger unreachable
  try { await withTable(() => d1Batch([{ sql: "DELETE FROM revi_history WHERE user_id = ? AND ref_id = ?", params: [w.uid, id] }]), make);
    await d1Batch([{ sql: "DELETE FROM revi_chat WHERE user_id = ? AND chat_id = ?", params: [w.uid, id] }]).catch(() => {});
    return NextResponse.json({ ok: true }); }
  catch (e) { return no(503, publicError(e, "revi history")); }
}
