import { cleanFeedback } from "@/lib/feedbackTable";
import { feedbackCounts, withFeedback } from "@/lib/feedback";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { d1All, d1Run } from "@/lib/d1";
import { claimsOf, tooMany } from "@/lib/auth";
import { isFullRole, personOf, roleOf } from "@/lib/roles";
import { ipOf } from "@/lib/human";

export const dynamic = "force-dynamic";
// What students tell us: 👍/👎 after a download (components/PaperFeedback) and 1–5 stars (components/AskRating). A rating
// is saved on the first tap; its reason and words follow with the same key. GET and PATCH: the admin's Feedback tab.
export async function POST(req: Request) {
  const f = cleanFeedback((await req.json().catch(() => null)) || {});
  if (!f) return NextResponse.json({ error: "bad" }, { status: 400 });
  if (await tooMany([`fb:ip:${ipOf(req)}`], 30)) return NextResponse.json({ error: "slow down" }, { status: 429 });
  const uid = (await claimsOf(req))?.sub || null;
  // the bare first tap can land after the words on a slow phone: it never wipes them (but a slip corrected from 1 to 5 stars drops the complaint). Changed words need the owner's yes again.
  await withFeedback(() => d1Run("INSERT INTO feedback (kind, paper_id, score, reason, note, user_id, at, k, pub) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (k) DO UPDATE SET score = excluded.score, reason = CASE WHEN (score > 3) <> (excluded.score > 3) THEN excluded.reason ELSE COALESCE(excluded.reason, reason) END, note = COALESCE(excluded.note, note), pub = CASE WHEN excluded.note IS NULL THEN pub ELSE excluded.pub END, done = NULL",
    [f.kind, f.paper, f.score, f.reason, f.note, uid, new Date().toISOString(), f.k, f.pub]));
  return new NextResponse(null, { status: 204 });
}

const admin = async (req: Request) => isFullRole(await roleOf(await personOf(req)));
const no = () => NextResponse.json({ error: "not allowed" }, { status: 403 });
const TODO = "kind IN ('paper', 'star') AND score < 4 AND NOT (kind = 'paper' AND score > 0) AND (reason IS NOT NULL OR note IS NOT NULL)";

export async function GET(req: Request) {
  if (!(await admin(req))) return no();
  if (new URL(req.url).searchParams.has("open")) return NextResponse.json({ count: (await withFeedback(() => d1All<{ n: number }>(`SELECT COUNT(*) n FROM feedback WHERE ${TODO} AND done IS NULL`)))[0]?.n || 0 });
  const cols = "f.id, f.kind, f.paper_id, f.score, f.reason, f.note, f.at, f.pub, f.done, u.full_name name, u.email";
  const [counts, todo, words] = await Promise.all([feedbackCounts(),
    withFeedback(() => d1All(`SELECT ${cols}, sb.name subject, p.year, COALESCE(b.short_name, b.name) body FROM (SELECT * FROM feedback WHERE ${TODO} ORDER BY done IS NOT NULL, at DESC LIMIT 100) f LEFT JOIN users u ON u.id = f.user_id LEFT JOIN papers p ON p.id = f.paper_id LEFT JOIN subjects sb ON sb.id = p.subject_id LEFT JOIN programs g ON g.id = sb.program_id LEFT JOIN bodies b ON b.id = g.body_id ORDER BY f.done IS NOT NULL, f.at DESC`)),
    withFeedback(() => d1All(`SELECT ${cols} FROM feedback f LEFT JOIN users u ON u.id = f.user_id WHERE f.kind = 'star' AND f.score > 3 AND (f.note IS NOT NULL OR f.reason IS NOT NULL) ORDER BY f.at DESC LIMIT 100`))]);
  return NextResponse.json({ counts, todo, words }, { headers: { "cache-control": "no-store" } });
}

/** done: looked at · show: the student's words on the home page (only ones they agreed to share) */
export async function PATCH(req: Request) {
  if (!(await admin(req))) return no();
  const b = (await req.json().catch(() => ({}))) as { id?: unknown; done?: unknown; show?: unknown };
  if (!Number.isInteger(b.id)) return NextResponse.json({ error: "bad" }, { status: 400 });
  if (typeof b.done === "boolean") await d1Run("UPDATE feedback SET done = ? WHERE id = ?", [b.done ? 1 : null, b.id as number]);
  if (typeof b.show === "boolean") { await d1Run("UPDATE feedback SET pub = ? WHERE id = ? AND kind = 'star' AND pub IS NOT NULL AND note IS NOT NULL", [b.show ? 2 : 1, b.id as number]); revalidateTag("feedback"); }
  return new NextResponse(null, { status: 204 });
}
