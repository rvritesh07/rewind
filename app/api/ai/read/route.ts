import { NextResponse } from "next/server";
import { isSyncKey } from "@/lib/d1";
import { photoImage, startPdf, storedPdf, svc, type Read } from "@/lib/aiServer";

// Reads a paper into questions (MuPDF + sharp). Runs in the heavy container; only our own site calls it
// (lib/aiServer readStored and readUpload), as Workers can't run those tools. Never public: it needs the sync key.
// Either a published paper's stored PDF ({ id, path }), or what a student just uploaded ({ id, pdf }
// or { id, photos }), which is read and thrown away.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bytes = (s: unknown) => { if (typeof s !== "string" || s.length > 8_000_000) throw new Error("bad file"); const b = Buffer.from(s, "base64"); if (!b.length) throw new Error("bad file"); return new Uint8Array(b); };

export async function POST(req: Request) {
  if (!(await isSyncKey(req.headers.get("x-sync-key")))) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  const { id, path, pdf, photos } = (await req.json().catch(() => ({}))) as { id?: string; path?: string; pdf?: string; photos?: string[] };
  if (!id || !UUID.test(id)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    let out: Read;
    if (pdf) out = await startPdf(id, bytes(pdf));
    else if (Array.isArray(photos) && photos.length) out = await svc<Read>("questions", { paper_id: id, images: await Promise.all(photos.slice(0, 10).map((p) => photoImage(bytes(p)))) });
    else if (path && typeof path === "string" && !path.includes("..")) out = await startPdf(id, await storedPdf(path));
    else return NextResponse.json({ error: "bad request" }, { status: 400 });
    return NextResponse.json(out, { headers: { "cache-control": "no-store" } });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
}
