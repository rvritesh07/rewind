import { NextResponse, after } from "next/server";
import { addNotice } from "@/lib/pushServer";
import { getPaper } from "@/lib/data";
import { paperTitle } from "@/lib/util";
import { d1All, d1Batch, d1One, d1Run, marks } from "@/lib/d1";
import { isStaff, who } from "@/lib/whoServer";
import { paperIdOf } from "@/lib/paperLink";

// "Request a paper" records (Cloudflare D1). New requests come in through /api/request.
// GET            → the signed-in student's own requests (not the ones they cleared)
// GET ?all=1     → every request (team only); GET ?open=1 → how many are still open (team only)
// PATCH {ids, status, paper?, reason?} → mark requests (team only): "done" can carry the paper that answers it (a link or
//   its id), "dismissed" a short reason the student sees
// DELETE {ids}   → the student clears requests from their own list (the team still sees them)
export const dynamic = "force-dynamic";
const H = { "cache-control": "no-store" };
const ID = /^[0-9a-f-]{36}$/;

// tables made before these columns existed get them on first use (each runs alone: one that already exists just fails)
async function addColumns() {
  for (const sql of ["ALTER TABLE paper_requests ADD COLUMN paper_id TEXT", "ALTER TABLE paper_requests ADD COLUMN reason TEXT",
    "ALTER TABLE paper_requests ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0", "CREATE INDEX IF NOT EXISTS requests_user ON paper_requests(user_id, created_at)"])
    await d1Batch([{ sql }]).catch(() => {});
}
async function withCols<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); }
  catch (e) { if (!/no such column/i.test(String((e as Error)?.message))) throw e; await addColumns(); return fn(); }
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams; const team = sp.has("all") || sp.has("open");
  const w = await who(req, team); if (!w) return NextResponse.json({ list: [] }, { status: 401, headers: H });
  if (team) {
    if (!isStaff(w)) return NextResponse.json({ error: "Team only" }, { status: 403, headers: H });
    if (sp.has("open")) return NextResponse.json({ count: (await d1One<{ n: number }>("SELECT COUNT(*) n FROM paper_requests WHERE status = 'open'"))?.n || 0 }, { headers: H });
    return NextResponse.json({ list: await d1All("SELECT * FROM paper_requests ORDER BY created_at DESC LIMIT 500") }, { headers: H });
  }
  const list = await withCols(() => d1All("SELECT id, created_at, body, course, subject, year, status, paper_id, reason FROM paper_requests WHERE user_id = ? AND hidden = 0 ORDER BY created_at DESC LIMIT 20", [w.uid])).catch(() => []);
  return NextResponse.json({ list }, { headers: H });
}

export async function PATCH(req: Request) {
  const w = await who(req, true); if (!isStaff(w)) return NextResponse.json({ error: "Team only" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { ids?: string[]; status?: string; paper?: string; reason?: string };
  const ids = (b.ids || []).filter((x) => ID.test(String(x))).slice(0, 90); const st = String(b.status || "");
  if (!ids.length || !/^[a-z_]{2,20}$/.test(st)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  // a pasted link (…/paper/<id>, with or without the site) or just the id; it has to be a real paper
  const raw = String(b.paper || "").trim(), pid = raw ? paperIdOf(raw) : null;
  if (raw && !pid) return NextResponse.json({ error: "That isn't a paper link." }, { status: 400 });
  if (pid && !(await d1One("SELECT id FROM papers WHERE id = ?", [pid]))) return NextResponse.json({ error: "No paper with that link." }, { status: 400 });
  const reason = st === "dismissed" ? String(b.reason || "").trim().slice(0, 200) || null : null;
  // students whose request this answers for the first time hear about it by email
  const fresh = st === "done" && pid ? await withCols(() => d1All<{ user_id: string | null }>(`SELECT DISTINCT user_id FROM paper_requests WHERE id IN (${marks(ids)}) AND status <> 'done' AND user_id IS NOT NULL`, ids)).catch(() => []) : [];
  // a dismissal is told by email too, once per request, with the team's reason
  const told = st === "dismissed" ? await withCols(() => d1All<{ user_id: string; subject: string; year: number | null; body: string | null; course: string | null; semester: string | null }>(`SELECT DISTINCT user_id, subject, year, body, course, semester FROM paper_requests WHERE id IN (${marks(ids)}) AND status <> 'dismissed' AND user_id IS NOT NULL`, ids)).catch(() => []) : [];
  await withCols(() => d1Run(`UPDATE paper_requests SET status = ?, paper_id = ?, reason = ? WHERE id IN (${marks(ids)})`, [st, st === "done" ? pid : null, reason, ...ids]));
  if (fresh.length && pid) {
    const p = await getPaper(pid).catch(() => null); const title = p ? paperTitle(p) : "Your paper";
    // a phone notification, a note in the app and an email (lib/pushServer addNotice)
    after(() => Promise.all(fresh.map((r) => addNotice({ user_id: r.user_id!, kind: "request-found", paper_id: pid, title }).catch((e) => console.error("request notice", (e as Error).message)))));
  }
  if (told.length) after(() => Promise.all(told.map((r) => addNotice({ user_id: r.user_id, kind: "request-dismissed", detail: reason,
    title: [[r.subject, r.year].filter(Boolean).join(" "), r.body, r.course, r.semester ? `Semester ${r.semester}` : ""].filter(Boolean).join(" · ") }).catch((e) => console.error("request notice", (e as Error).message)))));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const w = await who(req); if (!w) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const ids = (((await req.json().catch(() => ({}))) as { ids?: unknown[] }).ids || []).filter((x) => ID.test(String(x))).slice(0, 50);
  if (!ids.length) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  await withCols(() => d1Run(`UPDATE paper_requests SET hidden = 1 WHERE user_id = ? AND id IN (${marks(ids)})`, [w.uid, ...ids]));
  return NextResponse.json({ ok: true }, { headers: H });
}
