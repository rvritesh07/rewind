import { NextResponse } from "next/server";
import { r2On, r2Signed } from "@/lib/r2";
import { UUID } from "@/lib/util";

// The picture at the top of a paper's card. Drawn ahead of time by a GitHub job (scripts/thumbs.ts) and kept on R2 as
// r2/thumbs/<id>.jpg; this only points the browser at it. Nothing is drawn here: drawing on Vercel used its free CPU
// time (4 hours a month), and it reads nothing from the database. A paper without a picture yet gets a 404 from R2,
// and the card shows its typed header instead.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  if (!UUID.test(params.id) || !r2On()) return new NextResponse(null, { status: 404 });
  const url = await r2Signed(`r2/thumbs/${params.id}.jpg`, { expires: 6 * 86400 });
  return NextResponse.redirect(url, { status: 302, headers: { "cache-control": "public, max-age=86400, s-maxage=86400" } });
}
