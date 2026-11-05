import { NextResponse } from "next/server";
import { isR2, r2Delete } from "@/lib/r2";
import { isAdminRequest } from "@/lib/storageAuth";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { paths?: string[] };
  const paths = (b.paths || []).filter(isR2).slice(0, 500);
  for (const p of paths) await r2Delete(p).catch(() => {});
  return NextResponse.json({ deleted: paths.length });
}
