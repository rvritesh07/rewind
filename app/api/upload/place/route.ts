import { NextResponse } from "next/server";
import { claimsOf } from "@/lib/auth";
import { CLASH } from "@/lib/review/crossCheck";
import { coreClient } from "@/lib/coreDb";
import { cleanSubjectName, subjectKey } from "@/lib/subjectName";
import type { PaperContent } from "@/lib/rebuild/types";

// A student's upload was read well, but where it belongs wasn't clear (the paper didn't print the university, the
// course, the subject or the year). The upload screen asks the student, and this files it at once: their score,
// the leaderboard and the "published" notice follow from the paper going live, as for any upload.
// The course must be one of the university's own; "not listed" leaves it for an admin with the student's answer.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const c = await claimsOf(req); if (!c) return err(401, "Please sign in again.");
  const b = (await req.json().catch(() => null)) as { itemId?: string; bodyId?: string; programId?: string; programName?: string; subject?: string; year?: number } | null;
  const uuid = /^[0-9a-f-]{36}$/;
  if (!b || !uuid.test(String(b.itemId)) || !uuid.test(String(b.bodyId))) return err(400, "Pick your university or board.");
  const year = Number(b.year); const subject = cleanSubjectName(String(b.subject || "").slice(0, 120).trim()) || String(b.subject || "").trim();
  if (!Number.isInteger(year) || year < 1990 || year > new Date().getFullYear()) return err(400, "Pick the year printed on the paper.");
  if (subject.length < 2) return err(400, "Type the subject.");
  const sb = coreClient(c.sub);
  const { data: it } = await sb.from("crawl_items").select("id,status,uploaded_by,content,suggested,reason").eq("id", b.itemId!).maybeSingle();
  if (!it || it.uploaded_by !== c.sub) return err(404, "Upload not found.");
  if (it.status !== "review") return err(409, "This paper was already filed.");
  if (String(it.reason || "").startsWith(CLASH)) return err(409, "This one needs a quick check by our team."); // the paper disagrees with what the student entered
  const content = (typeof it.content === "string" ? JSON.parse(it.content) : it.content) as PaperContent | null;
  if (!content || content.quality?.garbled || (content.quality?.score ?? 0) < 70) return err(409, "This one needs a quick check by our team.");
  const g = (typeof it.suggested === "string" ? JSON.parse(it.suggested) : it.suggested || {}) as Record<string, unknown>;
  const { data: body } = await sb.from("bodies").select("id,name").eq("id", b.bodyId!).eq("active", true).maybeSingle();
  if (!body) return err(400, "Pick your university or board from the list.");

  // a course that isn't listed: an admin adds it (students can't create courses), with the student's answer on the item
  const prog = b.programId && uuid.test(b.programId) ? (await sb.from("programs").select("id,name").eq("id", b.programId).eq("body_id", body.id).maybeSingle()).data : null;
  const suggested = { ...g, body_id: body.id, program_id: prog?.id || null, program_name: prog?.name || String(b.programName || "").slice(0, 80).trim() || null, subject_id: null, subject_name: subject, year };
  if (!prog) {
    await sb.from("crawl_items").update({ suggested, reason: "Student says the course isn't listed — check and add it", updated_at: new Date().toISOString() }).eq("id", it.id);
    return NextResponse.json({ status: "review" });
  }
  // the subject: reuse this course's own under any spelling, else add it (as an upload the AI read does)
  const { data: have } = await sb.from("subjects").select("id,name").eq("program_id", prog.id).eq("active", true);
  let subject_id = (have || []).find((x: { name: string }) => subjectKey(x.name) === subjectKey(subject))?.id as string | undefined;
  if (!subject_id) {
    const { data, error } = await sb.from("subjects").upsert({ program_id: prog.id, name: subject }, { onConflict: "program_id,name" }).select("id").single();
    if (error) return err(500, error.message); subject_id = data.id;
  }
  const key = { subject_id, year, variant: String(g.variant || "Main exam"), language: String(g.language || "English") };
  const { data: p, error } = await sb.from("papers").insert({ ...key, content, origin: "upload", verified: false, uploaded_by: c.sub }).select("id").single();
  const where = [body.name, prog.name, subject, year].join(" · ");
  if (error?.code === "23505") {
    const { data: ex } = await sb.from("papers").select("id").match(key).maybeSingle();
    await sb.from("crawl_items").update({ status: "skipped", reason: "Student filed it: already on the site", suggested, updated_at: new Date().toISOString() }).eq("id", it.id);
    return NextResponse.json({ status: "duplicate", paperId: ex?.id || null, where });
  }
  if (error) return err(500, error.message);
  await sb.from("crawl_items").update({ status: "published", paper_id: p.id, reason: "Filed by the student", suggested: { ...suggested, subject_id }, updated_at: new Date().toISOString() }).eq("id", it.id);
  return NextResponse.json({ status: "published", paperId: p.id, where });
}

const err = (status: number, error: string) => NextResponse.json({ error }, { status });
