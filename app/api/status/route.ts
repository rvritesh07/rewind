import { d1All } from "@/lib/d1";
import { mailProbe } from "@/lib/mail";
export const dynamic = "force-dynamic";

// Is the site's data answering? Reads one row: "SELECT 1" still answers after D1's daily read limit is used up, a real
// table read doesn't. The CDN keeps the answer 30 s, so however many visitors check, it costs ~2 rows a minute.
export async function GET() {
  const ok = await d1All("SELECT id FROM bodies LIMIT 1").then(() => true, () => false);
  return Response.json({ ok, mail: await mailProbe().catch(() => "?") }, { headers: { "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=30" } });
}
