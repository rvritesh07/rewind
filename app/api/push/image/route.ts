import { r2Get, r2On } from "@/lib/r2";
import { NOTIFY_IMAGE } from "@/lib/pushServer";

// The picture of a phone notification: the phone fetches it when the notification arrives. Only r2/notify/<uuid>.jpg
// (pictures an admin added to an announcement, meant for everyone). Sent from this address itself, not a redirect to
// R2: Chrome on Android drops a notification picture that sits behind a cross-site redirect. The bucket stays private.
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams.get("p") || "";
  if (!NOTIFY_IMAGE.test(p) || !r2On()) return new Response("Not found", { status: 404 });
  const r = await r2Get(p);
  if (!r.ok) return new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=300" } });
  return new Response(r.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
}
