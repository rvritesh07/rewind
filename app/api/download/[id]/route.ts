import { NextResponse } from "next/server";
import { getPaper } from "@/lib/data";
import { fileUrl } from "@/lib/supabase";
import { adminClient } from "@/lib/supabaseAdmin";
import { isR2, r2Signed } from "@/lib/r2";
import { slug, paperTitle } from "@/lib/util";
import { downloadLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const p = await getPaper(params.id);
  if (!p) return new NextResponse("Paper not found", { status: 404 });
  const slow = await downloadLimit(_req); if (slow) return slow;
  try { await adminClient().rpc("increment_download", { pid: p.id }); } catch { /* counting is best-effort */ }
  if (!p.file_path) return NextResponse.redirect(new URL(`/paper/${p.id}?print=1`, _req.url), 302);
  const name = `${slug(`${paperTitle(p)} ${p.variant}`)}.pdf`;
  if (isR2(p.file_path)) return NextResponse.redirect(await r2Signed(p.file_path, { filename: name, expires: 300 }), 302);
  return NextResponse.redirect(`${fileUrl(p.file_path)}?download=${encodeURIComponent(name)}`, 302);
}
