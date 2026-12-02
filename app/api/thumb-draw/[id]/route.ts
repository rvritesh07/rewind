import { NextResponse } from "next/server";
import { d1One, isSyncKey } from "@/lib/d1";
import { r2Get, r2On, r2Put } from "@/lib/r2";
import { firstPageThumb } from "@/lib/crawler/pdfsplit";
import { UUID } from "@/lib/util";

export const dynamic = "force-dynamic";
// Draws a paper's card picture the first time someone sees the card (runs in the rewind-heavy container, which has
// MuPDF and sharp): /api/thumb finds no picture, the site's worker (workers/site/worker.ts) asks here, the picture is
// kept on R2 for everyone after and sent straight back. The GitHub job (scripts/thumbs.ts) still fills in the rest.
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!(await isSyncKey(req.headers.get("x-sync-key")))) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  if (!UUID.test(id) || !r2On()) return new NextResponse(null, { status: 404 });
  const at = `r2/thumbs/${id}.jpg`;
  const have = await r2Get(at);
  if (have.ok) return new NextResponse(await have.arrayBuffer(), { headers: { "content-type": "image/jpeg" } }); // another request drew it
  const p = await d1One<{ file_path: string }>("SELECT file_path FROM papers WHERE id = ? AND published AND file_path LIKE 'r2/%'", [id]);
  if (!p) return new NextResponse(null, { status: 404 }); // a typed-out paper with no file: its card shows the typed header
  const pdf = await r2Get(p.file_path); if (!pdf.ok) return new NextResponse(null, { status: 404 });
  const img = await firstPageThumb(new Uint8Array(await pdf.arrayBuffer()), 480, 0.7);
  await r2Put(at, img, "image/jpeg");
  return new NextResponse(img, { headers: { "content-type": "image/jpeg" } });
}
