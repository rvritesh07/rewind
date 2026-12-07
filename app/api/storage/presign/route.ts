import { NextResponse } from "next/server";
import { r2On, r2Signed, R2_PREFIX } from "@/lib/r2";
import { isStaffRequest } from "@/lib/storageAuth";

export const dynamic = "force-dynamic";
// Returns a 10-minute upload link to R2 for admins and server jobs. {fallback:true} = R2 is not set up here (local dev without keys).
export async function POST(req: Request) {
  if (!(await isStaffRequest(req))) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (!r2On()) return NextResponse.json({ fallback: true });
  const b = (await req.json().catch(() => ({}))) as { path?: string; get?: boolean };
  let path = String(b.path || "").replace(/^\/+/, ""); if (!path || path.includes("..")) return NextResponse.json({ error: "Bad path" }, { status: 400 });
  if (!path.startsWith(R2_PREFIX)) path = R2_PREFIX + path;
  if (b.get) return NextResponse.json({ url: await r2Signed(path, { expires: 300 }) }); // admin preview of any stored file
  return NextResponse.json({ path, url: await r2Signed(path, { method: "PUT", expires: 600 }) });
}
