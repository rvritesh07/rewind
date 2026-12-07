import { FIG_PREFIX, r2Get, r2On } from "@/lib/r2";

// Diagrams and clean scans inside retyped papers (stored on R2 under figures/). Public, and never change once saved,
// so browsers and Cloudflare's cache keep them for a year — R2 is read about once per picture.
export const dynamic = "force-dynamic";
const TYPES: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };
export async function GET(_req: Request, props: { params: Promise<{ p: string[] }> }) {
  const params = await props.params;
  const path = (params.p || []).join("/");
  const ext = path.split(".").pop()?.toLowerCase() || "";
  if (!r2On() || !TYPES[ext] || path.includes("..") || !/^[a-z0-9/_\-.]+$/i.test(path)) return new Response("Not found", { status: 404 });
  const r = await r2Get(FIG_PREFIX + path);
  if (!r.ok) return new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=300" } });
  return new Response(r.body, { headers: { "content-type": TYPES[ext], "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
}
