import { NextResponse } from "next/server";
import { d1Batch, d1One, withTable } from "@/lib/d1";
import { who } from "@/lib/whoServer";
import { publicError } from "@/lib/publicError";
import { cleanDrops, cleanGone, cleanPapers, cleanSearches, mergeRecent, RECENT_TABLE as TABLE, type RStore } from "@/lib/recentMerge";

// A signed-in student's "Recently viewed" (papers opened and searches), so it is the same on the laptop and the phone.
// POST { papers, searches, clear?, drop? } → merges this device's lists into the account's and returns the result. One small
// row per student, read and written by its key (lib/recent.ts keeps the device copy, lib/recentSync.ts sends it).
export const dynamic = "force-dynamic";
const make = () => d1Batch([{ sql: TABLE }]);
const no = (status: number, msg: string) => NextResponse.json({ error: msg }, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  const w = await who(req); if (!w) return no(401, "Please sign in.");
  const b = (await req.json().catch(() => ({}))) as { papers?: unknown; searches?: unknown; clear?: unknown; drop?: unknown };
  try {
    const row = await withTable(() => d1One<{ data: string }>("SELECT data FROM user_recent WHERE user_id = ?", [w.uid]), make);
    let had: RStore = { p: [], s: [], c: 0 };
    try { if (row) { const d = JSON.parse(row.data); had = { p: cleanPapers(d.p), s: cleanSearches(d.s), c: Number(d.c) || 0, d: cleanGone(d.d) }; } } catch {}
    // clear: everything up to now (the server's clock, so one device's wrong clock can't hide newer items for long)
    const next = mergeRecent(had, cleanPapers(b.papers), cleanSearches(b.searches), b.clear === true ? Date.now() : 0, cleanDrops(b.drop));
    const data = JSON.stringify(next);
    if (data !== row?.data) await d1Batch([{ sql: "INSERT INTO user_recent (user_id, data) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')", params: [w.uid, data] }]);
    return NextResponse.json(next, { headers: { "cache-control": "no-store" } });
  } catch (e) { return no(503, publicError(e, "recent")); }
}
