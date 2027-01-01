import { NextResponse } from "next/server";
import { d1Batch, withTable } from "@/lib/d1";
import { countersOf, VISITS_TABLE, type Hit } from "@/lib/visits";
import { istDay } from "@/lib/passRule";
import { ipOf } from "@/lib/human";

// One page view or step, added to the day's totals (lib/visits). Never fails a page and never says anything back.
export const dynamic = "force-dynamic";
// shortcut: counted per running server, so a flood can get a few times more through; move to rateHit if it's ever abused
const seen = new Map<string, number>(); let minute = 0;
export async function POST(req: Request) {
  const ok = new NextResponse(null, { status: 204 }), now = Math.floor(Date.now() / 60_000);
  if (now !== minute) { minute = now; seen.clear(); }
  const ip = ipOf(req), n = (seen.get(ip) || 0) + 1; seen.set(ip, n); if (n > 90) return ok;
  const site = req.headers.get("sec-fetch-site"); if (site && site !== "same-origin") return ok;
  const h = (await req.text().then((t) => (t.length < 1200 ? JSON.parse(t) : null)).catch(() => null)) as Hit | null; if (!h || typeof h !== "object") return ok;
  const c = countersOf(h, req.headers.get("user-agent") || "", new Date(Date.now() + 198e5).getUTCHours()); if (!c.length) return ok;
  const day = istDay(), add = { sql: `INSERT INTO visits (day, kind, k, n) VALUES ${c.map(() => "(?, ?, ?, 1)").join(", ")} ON CONFLICT (day, kind, k) DO UPDATE SET n = n + 1`, params: c.flatMap(([kind, k]) => [day, kind, k]) };
  await withTable(() => d1Batch([add]), () => d1Batch([{ sql: VISITS_TABLE }])).catch((e) => console.error("visit", (e as Error).message));
  return ok;
}
