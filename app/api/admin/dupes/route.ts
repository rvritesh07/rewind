import { NextResponse } from "next/server";
import { d1All, d1Run } from "@/lib/d1";
import { personOf, roleOf, isFullRole } from "@/lib/roles";
import { mergePaper } from "@/lib/mergePaper";

// Admin → Duplicates: pairs that are probably one paper (scripts/dupes.ts), for the owner or an admin to decide.
//   GET: the open pairs, both papers named;  POST {a, b, action: "keep-a" | "keep-b" | "different"}
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/;
const allowed = async (req: Request) => isFullRole(await roleOf(await personOf(req)));

export async function GET(req: Request) {
  if (!(await allowed(req))) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  const rows = await d1All(`SELECT d.a, d.b, d.score, d.how,
      pa.year AS a_year, pa.variant AS a_variant, sa.name AS a_subject, ga.name AS a_course, ba.name AS a_body, pa.file_path IS NOT NULL AS a_file, pa.content IS NOT NULL AS a_typed,
      pb.year AS b_year, pb.variant AS b_variant, sb.name AS b_subject, gb.name AS b_course, bb.name AS b_body, pb.file_path IS NOT NULL AS b_file, pb.content IS NOT NULL AS b_typed
    FROM paper_dupes d
    JOIN papers pa ON pa.id = d.a JOIN subjects sa ON sa.id = pa.subject_id JOIN programs ga ON ga.id = sa.program_id JOIN bodies ba ON ba.id = ga.body_id
    JOIN papers pb ON pb.id = d.b JOIN subjects sb ON sb.id = pb.subject_id JOIN programs gb ON gb.id = sb.program_id JOIN bodies bb ON bb.id = gb.body_id
    WHERE d.status = 'open' AND pa.published AND pb.published ORDER BY d.score DESC LIMIT 200`).catch(() => []);
  return NextResponse.json({ pairs: rows }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  if (!(await allowed(req))) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { a?: string; b?: string; action?: string } | null;
  if (!b || !UUID.test(String(b.a)) || !UUID.test(String(b.b)) || !["keep-a", "keep-b", "different"].includes(String(b.action))) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const pair = (await d1All<{ score: number; how: string }>("SELECT score, how FROM paper_dupes WHERE a = ? AND b = ? AND status = 'open'", [b.a, b.b]))[0];
  if (!pair) return NextResponse.json({ error: "Already decided" }, { status: 409 });
  if (b.action === "different") await d1Run("UPDATE paper_dupes SET status = 'different' WHERE a = ? AND b = ?", [b.a, b.b]);
  else {
    const [keep, drop] = b.action === "keep-a" ? [b.a!, b.b!] : [b.b!, b.a!];
    await mergePaper(keep, drop, pair.score, `${pair.how} · admin`);
    await d1Run("UPDATE paper_dupes SET status = 'merged' WHERE a = ? AND b = ?", [b.a, b.b]);
    (await import("next/cache")).revalidateTag("catalog");
  }
  return NextResponse.json({ ok: true });
}
