import { NextResponse } from "next/server";
import { r2On, r2Signed } from "@/lib/r2";
import { UUID } from "@/lib/util";

// The picture at the top of a paper's card. Drawn ahead of time by a GitHub job (scripts/thumbs.ts) and kept on R2 as
// r2/thumbs/<id>.jpg; nothing is drawn here (drawing here would spend the site's CPU time) and nothing is read from the
// database. Served from the site's own address so phones keep it: a picture never changes (a redrawn one would get a
// new ?v= in the card), so it is cached for a year by the browser and Cloudflare's CDN, and the app's offline worker keeps
// the last few hundred (public/sw.js). From another address (R2), Chrome would count each kept picture as ~7 MB of the
// app's storage and could clear the offline papers. A paper without a picture yet gets a 404 the browser doesn't keep,
// and the card shows its typed header until the picture exists.
const YEAR = "public, max-age=31536000, s-maxage=31536000, immutable";
export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!UUID.test(params.id) || !r2On()) return new NextResponse(null, { status: 404 });
  const r = await fetch(await r2Signed(`r2/thumbs/${params.id}.jpg`), { cache: "no-store", signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r || !r.ok || !r.body) {
    const missing = r?.status === 404; // not drawn yet: the CDN asks R2 again within the hour, the phone every time
    return new NextResponse(null, { status: missing ? 404 : 502, headers: { "cache-control": missing ? "public, max-age=0, s-maxage=3600" : "no-store" } });
  }
  const headers: Record<string, string> = { "content-type": "image/jpeg", "cache-control": YEAR };
  const n = r.headers.get("content-length");if (n) headers["content-length"] = n;
  return new NextResponse(r.body, { headers });
}
