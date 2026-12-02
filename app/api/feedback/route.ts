import { NextResponse } from "next/server";
import { d1All, d1Run } from "@/lib/d1";
import { claimsOf, tooMany } from "@/lib/auth";
import { isFullRole, personOf, roleOf } from "@/lib/roles";

export const dynamic = "force-dynamic";
// What students tell us in one tap: "Was this the right paper?" after a download (components/PaperFeedback) and the
// "would you recommend Rewind?" question (components/AskNps). GET: the latest of both, for the owner and admins.
const TABLE = "CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, paper_id TEXT, score INTEGER NOT NULL, reason TEXT, note TEXT, user_id TEXT, at TEXT NOT NULL)";
let made = false;
const table = async () => { if (!made) { await d1Run(TABLE); await d1Run("CREATE INDEX IF NOT EXISTS feedback_at ON feedback (kind, at)"); made = true; } };
const REASONS = ["wrong", "blurry", "missing", "other"];
const ipOf = (req: Request) => req.headers.get("x-real-ip") || req.headers.get("cf-connecting-ip") || "unknown";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { kind?: string; paper?: string; score?: number; reason?: string; note?: string };
  const kind = b.kind === "nps" ? "nps" : b.kind === "paper" ? "paper" : null;
  const score = Number(b.score), note = String(b.note || "").trim().slice(0, 600) || null;
  if (!kind || !Number.isInteger(score)) return NextResponse.json({ error: "bad" }, { status: 400 });
  if (kind === "paper" && (!UUID.test(String(b.paper)) || ![1, -1].includes(score))) return NextResponse.json({ error: "bad" }, { status: 400 });
  if (kind === "nps" && (score < 0 || score > 10)) return NextResponse.json({ error: "bad" }, { status: 400 });
  const reason = kind === "paper" && score < 0 && REASONS.includes(String(b.reason)) ? String(b.reason) : null;
  if (await tooMany([`fb:ip:${ipOf(req)}`], 30)) return NextResponse.json({ error: "slow down" }, { status: 429 });
  await table();
  await d1Run("INSERT INTO feedback (kind, paper_id, score, reason, note, user_id, at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [kind, kind === "paper" ? b.paper : null, score, reason, note, (await claimsOf(req))?.sub || null, new Date().toISOString()]);
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  if (!isFullRole(await roleOf(await personOf(req)))) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  await table();
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const [papers, nps, sum] = await Promise.all([
    d1All("SELECT f.paper_id, f.score, f.reason, f.note, f.at, c.subject, c.year, c.body FROM feedback f LEFT JOIN paper_catalog c ON c.id = f.paper_id WHERE f.kind = 'paper' AND (f.score < 0 OR f.note IS NOT NULL) ORDER BY f.at DESC LIMIT 60"),
    d1All("SELECT score, note, at FROM feedback WHERE kind = 'nps' AND note IS NOT NULL ORDER BY at DESC LIMIT 40"),
    d1All<{ kind: string; good: number; bad: number; n: number }>("SELECT kind, SUM(CASE WHEN (kind = 'paper' AND score > 0) OR (kind = 'nps' AND score >= 9) THEN 1 ELSE 0 END) good, SUM(CASE WHEN (kind = 'paper' AND score < 0) OR (kind = 'nps' AND score <= 6) THEN 1 ELSE 0 END) bad, COUNT(*) n FROM feedback WHERE at >= ? GROUP BY kind", [since]),
  ]);
  return NextResponse.json({ papers, nps, sum }, { headers: { "cache-control": "no-store" } });
}
