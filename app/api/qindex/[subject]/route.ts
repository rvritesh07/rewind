import { r2Get, r2On } from "@/lib/r2";
import { UUID } from "@/lib/util";

// A subject's question file (lib/questions Shard), built by the "Question index" GitHub job. Kept by Cloudflare's CDN for a
// day, so each subject's file is read from R2 about once a day however many students open it. No database reads.
export const dynamic = "force-dynamic";
export async function GET(_: Request, props: { params: Promise<{ subject: string }> }) {
  const params = await props.params;
  const miss = () => new Response(null, { status: 404, headers: { "cache-control": "public, max-age=600, s-maxage=3600" } });
  if (!UUID.test(params.subject) || !r2On()) return miss();
  const r = await r2Get(`r2/qindex/${params.subject}.json`).catch(() => null);
  if (!r?.ok) return miss();
  // a file from before every list was rebuilt (1 Jan 2027, headings taken out) is kept only until the rebuilt one is there
  const old = Date.parse(r.headers.get("last-modified") || "") < Date.UTC(2027, 0, 1, 17);
  return new Response(r.body, { headers: { "content-type": "application/json", "cache-control": old ? "public, max-age=600, s-maxage=600" : "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" } });
}
