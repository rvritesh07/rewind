import { NextResponse } from "next/server";
import { getPapersByIds } from "@/lib/data";
import { getLang } from "@/lib/lang";
import { bodyLabel, loc } from "@/lib/util";

// Fresh titles for papers kept on the device ("Pick up where you left off"): papers that were removed or hidden
// come back missing, and renamed ones come back with their current name and year.
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") || "").split(",").filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 12);
  if (!ids.length) return NextResponse.json({ papers: [] });
  const lang = await getLang();
  const rows = await getPapersByIds(ids);
  const papers = rows.filter((p) => p.published).map((p) => ({ id: p.id, title: `${loc(lang, p.subject, p.subject_hi)} ${p.year}`, sub: `${bodyLabel(lang, p)} · ${p.variant}` }));
  return NextResponse.json({ papers }, { headers: { "cache-control": "private, max-age=60" } });
}
