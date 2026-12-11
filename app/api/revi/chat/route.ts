import { NextResponse } from "next/server";
import { d1Batch, d1One, withTable } from "@/lib/d1";
import { who } from "@/lib/whoServer";
import { publicError } from "@/lib/publicError";
import { cleanChat, REVI_CHAT_TABLE } from "@/lib/reviChat";

// One saved Revi chat. GET ?id= → { turns } to reopen it; POST { id, turns } → saves it (the whole conversation, so a
// later answer never leaves a half-saved chat behind). The entry in "Recent" is written separately, by /api/revi/history.
export const dynamic = "force-dynamic";
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const make = () => d1Batch([{ sql: REVI_CHAT_TABLE }]); // only if the table is missing (withTable)
const no = (status: number, msg: string) => NextResponse.json({ error: msg }, { status, headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const w = await who(req); if (!w) return no(401, "Please sign in.");
  const id = new URL(req.url).searchParams.get("id") || ""; if (!ID.test(id)) return no(400, "Bad chat");
  try {
    const row = await withTable(() => d1One<{ data: string }>("SELECT data FROM revi_chat WHERE user_id = ? AND chat_id = ?", [w.uid, id]), make);
    return NextResponse.json({ turns: row ? cleanChat(JSON.parse(row.data)) : [] }, { headers: { "cache-control": "no-store" } });
  } catch (e) { return no(503, publicError(e, "revi chat")); }
}

export async function POST(req: Request) {
  const w = await who(req); if (!w) return no(401, "Please sign in.");
  const b = (await req.json().catch(() => ({}))) as { id?: string; turns?: unknown };
  if (!ID.test(String(b.id))) return no(400, "Bad chat");
  const turns = cleanChat(b.turns);
  if (!turns.length) return no(400, "Nothing to save");
  try {
    await withTable(() => d1Batch([{ sql: "INSERT INTO revi_chat (user_id, chat_id, data) VALUES (?, ?, ?) ON CONFLICT (user_id, chat_id) DO UPDATE SET data = excluded.data, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')", params: [w.uid, b.id, JSON.stringify(turns)] }]), make);
    return NextResponse.json({ ok: true });
  } catch (e) { return no(503, publicError(e, "revi chat")); }
}
