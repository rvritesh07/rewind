import "server-only";
import { r2Get, r2On } from "@/lib/r2";
import { NOTIFY_IMAGE } from "@/lib/pushServer";

/** A picture an admin or writer added (r2/notify/<uuid>.jpg, meant for everyone), sent from our own address. */
export async function sendPicture(p: string) {
  if (!NOTIFY_IMAGE.test(p) || !r2On()) return new Response("Not found", { status: 404 });
  const r = await r2Get(p);
  if (!r.ok) return new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=300" } });
  return new Response(r.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
}
