import { NextResponse } from "next/server";
import { isSyncKey } from "@/lib/d1";
import { startPdf, storedPdf } from "@/lib/aiServer";

// Reads a published paper's stored PDF into questions (MuPDF + sharp). Only our own server calls this: the Cloudflare
// copy of the site, which can't run those tools (lib/aiServer readStored). Never public: it needs the service key.
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function POST(req: Request) {
  if (!(await isSyncKey(req.headers.get("x-sync-key")))) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  const { id, path } = (await req.json().catch(() => ({}))) as { id?: string; path?: string };
  if (!id || !UUID.test(id) || !path || typeof path !== "string" || path.includes("..")) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try { return NextResponse.json(await startPdf(id, await storedPdf(path)), { headers: { "cache-control": "no-store" } }); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
}
