import { cleanSubjectName, subjectKey } from "@/lib/subjectName";
import { mailUser } from "@/lib/mail";
import { uploadReceived } from "@/lib/emailTemplates";
import { claimsOf } from "@/lib/auth";
import { rateHit } from "@/lib/limits";
import { isPaperTeam, roleOf } from "@/lib/roles";
import { addNotice } from "@/lib/pushServer";
import { NextResponse } from "next/server";
import { after } from "next/server";
import type { Db } from "@/lib/coreDb";
import { coreClient } from "@/lib/coreDb";
import { pickCourse } from "@/lib/courses";
import { d1All } from "@/lib/d1";
import { overlap, pieces, textOf, verdict } from "@/lib/dupes";
import { deletePaperFiles } from "@/lib/paperFiles";
import { parsePaper, scoreContent } from "@/lib/rebuild/parse";
import { aiEnabled, findFigures, readWithAI } from "@/lib/rebuild/ai";
import { makeScan } from "@/lib/rebuild/scan";
import { cropFigures, hasFigureHints, locateFigures, missingFigures, placeFigures } from "@/lib/rebuild/figures";
import type { PaperContent } from "@/lib/rebuild/types";
import { CLASH, crossCheck } from "@/lib/review/crossCheck";
import { identify, type CatBody, type CatProgram, type CatSubject, type Identity } from "@/lib/rebuild/identify";
import type { Line } from "@/lib/rebuild/extract";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// no daily total any more (uploads run on Rewind's own Cloudflare container); only a
// per-person guard against a script or a stuck phone sending the same thing over and over. Admins are not limited.
const HOURLY_LIMIT = 15;
const noStore = (i: RequestInfo | URL, init?: RequestInit) => fetch(i, { ...init, cache: "no-store" });

// A signed-in student or admin sends the text lines of one paper (read in their browser: PDF text or OCR).
// We rebuild it, work out where it belongs and publish it — or put it in the admin Inbox when unsure.
export async function POST(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return err(401, "Please sign in to upload.");
  const c = await claimsOf(req); const u = c ? { user: { id: c.sub } } : null;
  if (!u?.user || !c) return err(401, "Please sign in again.");
  const role = await roleOf({ id: c.sub, email: c.email, confirmed: !!c.ec }); const isAdmin = isPaperTeam(role); // the whole team uploads like admins (no daily limit, keeps the original)
  const sb = coreClient(u.user.id);

  const body = await req.json().catch(() => null) as { lines?: Line[]; images?: Array<{ mime?: string; data?: string }>; pages?: number; fileName?: string; filePath?: string; fileSize?: number; bodyId?: string; bodyName?: string; year?: number; course?: string; subject?: string } | null;
  if (!body || (!Array.isArray(body.lines) && !Array.isArray(body.images))) return err(400, "Nothing to read.");
  const lines = (body.lines || []).slice(0, 20000).filter((l) => l && typeof l.text === "string").map((l) => ({ text: String(l.text).slice(0, 2000), page: Number(l.page) || 1, size: Number(l.size) || 10, ...(Number.isFinite(l.rightNum) ? { rightNum: Number(l.rightNum) } : {}) }));
  const images = (body.images || []).slice(0, 16).filter((i) => typeof i?.data === "string" && /^image\/(jpeg|png|webp)$/.test(i.mime || "")).map((i) => ({ mime: i.mime!, data: i.data! }));
  const pages = Math.max(1, Math.min(200, Number(body.pages) || 1));
  const fileName = String(body.fileName || "Uploaded paper").slice(0, 200);

  if (!isAdmin) {
    // every request counts at once (a script sending many together); the browser may send a paper twice (once more
    // with its own OCR text), hence twice the papers
    if (!(await rateHit([`up:${u.user.id}`], 3600, HOURLY_LIMIT * 2).catch(() => true))) return err(429, `That's ${HOURLY_LIMIT} papers in the last hour — thank you! Please wait a little before the next one.`);
    const since = new Date(Date.now() - 3_600_000).toISOString();
    const [a, b] = await Promise.all([
      sb.from("crawl_items").select("id", { count: "exact", head: true }).eq("uploaded_by", u.user.id).gte("created_at", since),
      sb.from("papers").select("id", { count: "exact", head: true }).eq("uploaded_by", u.user.id).gte("created_at", since),
    ]);
    if ((a.count || 0) + (b.count || 0) >= HOURLY_LIMIT) return err(429, `That's ${HOURLY_LIMIT} papers in the last hour — thank you! Please wait a little before the next one.`);
  }
  const filePath = isAdmin && body.filePath ? String(body.filePath) : null; // only admins may keep the original file

  const uid = u.user.id, fileSize = body.fileSize;
  // the university / board the student picked: college papers often don't print it, and without it the paper can't be filed
  const hintBodyId = typeof body.bodyId === "string" && /^[0-9a-f-]{36}$/.test(body.bodyId) ? body.bodyId : null;
  // what the student filled in on the upload form: the university / board / exam (picked, or typed when it isn't listed) and
  // the year are required; course and subject are optional. The paper's own printed details still win where it has them.
  const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const hintName = hintBodyId ? "" : txt(body.bodyName, 120), hintCourse = txt(body.course, 80), hintSubject = txt(body.subject, 120);
  const hintYear = Number.isInteger(body.year) && body.year! >= 1990 && body.year! <= new Date().getFullYear() ? body.year! : null;
  if (!isAdmin && !hintBodyId && hintName.length < 3) return err(400, "Pick the university, board or exam this paper is from.");
  if (!isAdmin && !hintYear) return err(400, "Pick the year of this paper.");
  // From here on the answer is streamed (one JSON object per line) so the uploader can show live progress.
  const enc = new TextEncoder();
  let gone = false; // the uploader closed the page: stop sending progress (the work itself goes on)
  const stream = new ReadableStream({
    cancel() { gone = true; },
    async start(ctl) {
      const emit = (o: object) => { if (gone) return; try { ctl.enqueue(enc.encode(JSON.stringify(o) + "\n")); } catch { gone = true; } };
      const ping = setInterval(() => emit({ t: "ping" }), 5000);
      emit({ t: "received" });
      // the paper is ours once it has arrived: the work carries on even if the student closes the page
      const job = (async () => {
        let r: Res;
        try { r = await work(emit); } catch (e) { r = E(500, (e as Error).message || "Something went wrong"); }
        emit({ t: "done", http: r.http, ...r.body });
        clearInterval(ping); try { ctl.close(); } catch { /* already closed */ }
        if (!isAdmin) await tell(r).catch(() => {}); // the student may have left: the result reaches them as a pop-up
      })();
      after(job);
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });

  // Outcomes a student hears about later. "Published" is told by the database itself when the paper goes live
  // (here, or after an admin's check); "review" says nothing until an admin decides.
  async function tell(r: Res) {
    const b = r.body as { status?: string; paperId?: string | null; where?: string; replaced?: boolean; error?: string };
    const row = b.status === "duplicate" ? { kind: "duplicate", paper_id: b.paperId || null, title: b.where || fileName, detail: null }
      : b.status === "published" && b.replaced ? { kind: "improved", paper_id: b.paperId || null, title: b.where || fileName, detail: null }
      : r.http >= 400 && r.http !== 499 ? { kind: "rejected", paper_id: null, title: fileName, detail: r.http >= 500 ? "Something went wrong on our side while reading it. Please upload it again." : b.error || null }
      : null;
    if (row) await addNotice({ user_id: uid, ...row }).catch((e) => console.error("notice", (e as Error).message));
    // waiting for the team's check: say we've got it (published and rejected are emailed with their notice)
    if (b.status === "review") await mailUser(uid, (name) => uploadReceived({ name, title: b.where || fileName }));
  }

  async function work(emit: (o: object) => void): Promise<Res> {
  // 1) Read: the AI reader when it's set up (page images, or the PDF's text), otherwise the rule-based reader.
  let content: PaperContent | null = null; let aiError = "";
  if (aiEnabled() && (images.length || lines.length)) {
    const text = lines.length ? lines.reduce((a, l, i) => a + (i && l.page !== lines[i - 1].page ? `\n--- page ${l.page} ---\n` : "\n") + l.text, "") : undefined;
    emit({ t: "stage", stage: "ai" });
    let last = 0;
    const ai = await readWithAI({ images: images.length ? images : undefined, text, pages }, 240_000, (txt) => {
      const now = Date.now(); if (now - last < 350) return; last = now;
      emit({ t: "ai", chars: txt.length, q: (txt.match(/"n"\s*:/g) || []).length });
    });
    if ("error" in ai) aiError = ai.error;
    else {
      if (!ai.isPaper) return E(422, "This doesn’t look like a question paper. Please upload the question paper itself, not notes or answers.");
      if (ai.content.sections.length) {
        content = ai.content;
        if (images.length) { // cut the diagrams out of the page images
          emit({ t: "stage", stage: "figures" });
          const log: string[] = [`pages:${images.length}`]; // kept with the paper so a missing figure can be traced
          try {
            if (hasFigureHints(content)) {
              const ai = await findFigures(images); log.push(`ai:${ai === null ? "failed" : ai.map((f) => `p${f.page}q${f.question || "?"}`).join(",") || "none"}`);
              const found = await locateFigures(images, ai); log.push(`found:${found.map((f) => `p${f.page}[${f.box.join(",")}]q${f.question || "?"}`).join(",") || "none"}`);
              if (found.length) placeFigures(content, found);
            } else log.push("no figure questions");
          } catch (e) { log.push(`locate error:${(e as Error).message}`); }
          for (let tries = 0; tries < 2; tries++) {
            try { const n = await cropFigures(sb, content, images); log.push(`cropped:${n}`); break; }
            catch (e) { log.push(`crop error:${(e as Error).message}`); }
          }
          // every paper keeps its original pages, cleaned like a scanner app: "View original" on the paper page, and the
          // original in front when it carries no other website's mark (scripts/originals.ts)
          {
            try { const sc = await makeScan(sb, images); content.scan = sc; log.push(`scan:${sc.length}p/${sc.reduce((a, x) => a + (x.kb || 0), 0)}KB`); }
            catch (e) { log.push(`scan error:${(e as Error).message}`); }
          }
          content.figLog = log.join(" · ").slice(0, 1500);
        } else if (content.sections.some((s) => s.questions.some((q) => q.figure))) content.figLog = "no page images were sent";
        scoreContent(content);
      } else aiError = "AI found no questions";
    }
  } else if (!aiEnabled()) aiError = "AI reader is not set up";
  if (!content) {
    if (!lines.length) return J({ needOcr: true, aiError }); // the browser scans the images and sends text
    if (lines.length < 12) return E(422, "We couldn’t read enough text. Try clearer photos: flat page, good light, whole page in the frame.");
    content = parsePaper(lines, pages); content.by = "rules";
  }
  emit({ t: "stage", stage: "filing" });
  const q = content.quality!;

  // 2) Identify where it belongs: the paper's own header (or what the AI read from it), then the catalogue.
  const m = content.meta || {};
  const idLines = [m.board, m.university, content.title, [m.course, m.semester ? `Semester ${m.semester}` : ""].filter(Boolean).join(" "), m.subject ? `Subject: ${m.subject}` : "", m.year ? `Examination ${m.year}` : "", m.examName]
    .filter(Boolean).map((text) => ({ text: String(text), page: 1, size: 10 }));
  const idIn = content.by === "ai" ? [...idLines, ...lines.slice(0, 30)] : [...lines];
  const bodies = (await sb.from("bodies").select("id,category_id,name,short_name,name_hi").eq("active", true)).data as CatBody[] || [];
  let id = identify(idIn, content, fileName, { bodies, programs: [], subjects: [] });
  // what the paper alone says, before any of the student's answers are mixed in (checked against them below)
  const printed = { bodyId: id.body_id, body: id.bodyLabel || id.newBody?.name || null, year: content.by === "ai" ? (m.year && m.year >= 1990 ? m.year : null) : id.year, course: m.course || null, subject: m.subject || null };
  // what the student picked, else where their own last published upload went: a student almost always uploads from
  // their own university and course, and college papers rarely print the university (it sent most uploads to the Inbox)
  const mem = !hintBodyId && !isAdmin ? await lastPlace(sb, uid).catch(() => null) : null;
  const hint = hintBodyId ? bodies.find((b) => b.id === hintBodyId) : mem ? bodies.find((b) => b.id === mem.body_id) : undefined;
  const hintText = hint?.name || hintName;
  if (hintText && !id.body_id && !id.newBody) { idIn.unshift({ text: hintText, page: 1, size: 10 }); id = identify(idIn, content, fileName, { bodies, programs: [], subjects: [] }); }
  let progs: CatProgram[] = []; // this university's courses
  const uni = (x: Identity) => (x.body_id ? bodies.find((b) => b.id === x.body_id)?.category_id : x.newBody?.category_id) === "universities";
  if (id.body_id) {
    const programs = progs = (await sb.from("programs").select("id,body_id,name").eq("body_id", id.body_id).eq("active", true)).data as CatProgram[] || [];
    const subjects = programs.length ? ((await sb.from("subjects").select("id,program_id,name,code").in("program_id", programs.map((p) => p.id))).data as CatSubject[] || []) : [];
    id = identify(idIn, content, fileName, { bodies, programs, subjects });
    // no course printed either: their last course at this university
    const course = hintCourse || (mem && id.body_id === mem.body_id ? mem.program : "");
    if (course && !id.program_id && !id.programName && !m.course) {
      idIn.unshift({ text: course, page: 1, size: 10 }); id = identify(idIn, content, fileName, { bodies, programs, subjects });
    }
    if (hintSubject && !id.subject_id && !m.subject) { idIn.unshift({ text: `Subject: ${hintSubject}`, page: 1, size: 10 }); id = identify(idIn, content, fileName, { bodies, programs, subjects }); }
  }
  const ownCourse = () => {
    if (id.program_id || !id.programName || !uni(id)) return;
    const c = pickCourse(id.programName, id.body_id ? progs : [], m.subject || ""); id.program_id = c && "id" in c ? c.id : null;
    id.programName = !c ? null : "id" in c ? progs.find((p) => p.id === c.id)!.name : c.make;
  };
  ownCourse();
  if (!id.year && hintYear) id.year = hintYear;
  if (!id.subjectName && hintSubject) id.subjectName = hintSubject;
  if (content.by === "ai") { // what the paper states about itself beats guesses from the layout
    if (!id.subject_id && m.subject) id.subjectName = m.subject.replace(/\s*\(?\b\d{3,}\b\)?\s*$/, "").trim();
    if (!id.program_id && !id.programName && m.course) id.programName = m.course.replace(/\s*[(\[]?\s*sem(ester)?[\s.-]*([ivx]+|\d+)\s*[)\]]?/i, "").trim() || m.course.trim(); // "BCA (Sem-IV)" → "BCA"
    // the university's own course whenever it has it; "Sem-V" or "Hist" is no course, and the student is asked
    ownCourse();
    if (!m.semester && m.course) { const sm = m.course.match(/sem(?:ester)?[\s.-]*([ivx]+|\d+)/i); if (sm) m.semester = sm[1]; }
    if (m.year && m.year >= 1990 && m.year <= new Date().getFullYear()) id.year = m.year;
    if (m.semester && id.variant === "Main exam") { const sn = m.semester.match(/\d+/)?.[0] || ({ i: "1", ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8" } as Record<string, string>)[m.semester.toLowerCase().replace(/[^ivx]/g, "")]; if (sn) id.variant = `Semester ${sn}`; }
    const miss: string[] = [];
    if (!id.body_id && !id.newBody) miss.push("board / university not printed on the paper — pick it");
    if (!id.programName) miss.push("class / course not recognised");
    if (!id.subjectName) miss.push("subject not recognised");
    if (!id.year) miss.push("year not found");
    id.confident = !miss.length; id.reason = miss.join(", ");
  }

  // the AI reader was busy (daily limit / overloaded) and only the simple reader ran: keep the upload and its file
  // in the inbox to be read again properly, instead of publishing a rough copy
  const busy = content.by === "rules" && /quota|rate|429|exhaust|overload|unavailable|503|timeout|timed out/i.test(aiError);
  if (busy) return review(sb, id, content, fileName, filePath, fileSize, uid, `AI reader busy (${aiError.slice(0, 80)}) — read again when it is free`, { ...summary0(), busy: true });
  // a student's answers that the paper contradicts: a person decides which is right
  const clash = isAdmin ? [] : crossCheck({ bodyId: hintBodyId, body: hintBodyId ? hint?.name : hintName, year: hintYear, course: hintCourse, subject: hintSubject }, printed);
  const good = id.confident && !clash.length && q.score >= 70 && !q.garbled;
  const summary = summary0();
  function summary0() { return { where: [id.bodyLabel, id.programName, id.subjectName, id.year, id.variant !== "Main exam" ? id.variant : null].filter(Boolean).join(" · "), questions: q.questions, score: q.score, figures: JSON.stringify(content!.sections).split('"src":').length - 1 }; }
  if (good) {
    // the same paper under another name (a different subject spelling or course): already on the site
    const twin = id.body_id && id.year ? await sameAs(id.body_id, id.year, id.variant, id.language, content).catch(() => null) : null;
    if (twin) return J({ status: "duplicate", paperId: twin, ...summary });
    try {
      const subject_id = await ensureCatalog(sb, id);
      const row = { subject_id, year: id.year, variant: id.variant, language: id.language, content, origin: "upload", verified: false, uploaded_by: uid, ...(filePath ? { file_path: filePath, file_size: fileSize || null } : {}) };
      const { data: p, error } = await sb.from("papers").insert(row).select("id").single();
      if (error?.code === "23505") {
        const { data: ex } = await sb.from("papers").select("id,content").eq("subject_id", subject_id).eq("year", id.year!).eq("variant", id.variant).eq("language", id.language).maybeSingle();
        // an AI retype replaces an older rule-based one of the same paper
        const old = ex?.content as PaperContent | null | undefined;
        if (ex && content.by === "ai" && (isAdmin || old?.by !== "ai" || (missingFigures(old) && !missingFigures(content)) || (!old?.scan?.length && !!content.scan?.length))) { // an admin re-upload always refreshes the paper
          await sb.from("papers").update({ content, ...(filePath ? { file_path: filePath, file_size: fileSize || null } : {}) }).eq("id", ex.id);
          return J({ status: "published", paperId: ex.id, reader: content.by, replaced: true, ...summary });
        }
        if (filePath) await deletePaperFiles(sb, [filePath]);
        return J({ status: "duplicate", paperId: ex?.id || null, ...summary });
      }
      if (error) throw new Error(error.message);
      return J({ status: "published", paperId: p.id, reader: content.by, aiError: aiError || undefined, ...summary });
    } catch (e) { return review(sb, id, content, fileName, filePath, fileSize, uid, `Could not file automatically: ${(e as Error).message}`, summary); }
  }
  const why = [clash.length ? `${CLASH}${clash.join("; ")}` : "", id.reason, q.score < 70 ? `quality ${q.score}/100${q.notes.length ? ` (${q.notes.join("; ")})` : ""}` : "", q.garbled ? "unreadable font" : ""].filter(Boolean).join(" · ");
  // read well, only where it belongs is unclear: the student is asked on the spot (app/api/upload/place) instead of waiting for an admin
  const ask = !isAdmin && !clash.length && q.score >= 70 && !q.garbled ? { bodyId: id.body_id, bodyName: id.body_id ? id.bodyLabel : null, program: id.programName, subject: id.subjectName, year: id.year } : undefined;
  return review(sb, id, content, fileName, filePath, fileSize, uid, why, { ...summary, reader: content.by, aiError: aiError || undefined, ...(ask ? { ask } : {}) });
  }
}

type Res = { http: number; body: Record<string, unknown> };
const J = (body: object): Res => ({ http: 200, body: body as Record<string, unknown> });
const E = (http: number, error: string): Res => ({ http, body: { error } });

async function review(sb: Db, id: Identity, content: unknown, fileName: string, filePath: string | null, fileSize: number | undefined, uid: string, reason: string, summary: object): Promise<Res> {
  const { data: row, error } = await sb.from("crawl_items").insert({
    source_id: null, url: `upload:${crypto.randomUUID()}`, entry: "", link_text: fileName, status: "review", reason, content, uploaded_by: uid,
    file_path: filePath, file_size: filePath ? fileSize || null : null,
    suggested: { body_id: id.body_id, new_body: id.newBody, program_id: id.program_id, program_name: id.programName, program_level: id.programLevel, subject_id: id.subject_id, subject_name: id.subject_id ? null : id.subjectName, year: id.year, variant: id.variant, language: id.language },
  }).select("id").single();
  if (error) return E(500, error.message);
  return J({ status: "review", reason, itemId: (row as { id?: string } | null)?.id || null, ...summary });
}

// Creates the body / course / subject when they are not in the catalogue yet. Returns the subject id.
async function ensureCatalog(sb: Db, id: Identity): Promise<string> {
  let bodyId = id.body_id;
  if (!bodyId && id.newBody) {
    if (id.newBody.category_id === "universities") await sb.from("categories").upsert({ id: "universities", name: "Universities", name_hi: "विश्वविद्यालय", sort: 3 }, { onConflict: "id", ignoreDuplicates: true });
    const { data, error } = await sb.from("bodies").upsert({ ...id.newBody, source: "upload" }, { onConflict: "category_id,name" }).select("id").single();
    if (error) throw new Error(error.message); bodyId = data.id;
  }
  if (!bodyId) throw new Error("no body");
  let programId = id.program_id;
  if (!programId) {
    const { data, error } = await sb.from("programs").upsert({ body_id: bodyId, name: id.programName, level: id.programLevel, active: true }, { onConflict: "body_id,name" }).select("id").single();
    if (error) throw new Error(error.message); programId = data.id;
  }
  if (id.subject_id) return id.subject_id;
  // tidy the name the same way as everywhere else and reuse the subject if this class already has it under any spelling
  const name = cleanSubjectName(id.subjectName || "") || id.subjectName || "";
  const { data: have } = await sb.from("subjects").select("id,name").eq("program_id", programId).eq("active", true);
  const hit = (have || []).find((x) => subjectKey(x.name) === subjectKey(name)); if (hit) return hit.id;
  const { data, error } = await sb.from("subjects").upsert({ program_id: programId, name }, { onConflict: "program_id,name" }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id;
}

const err = (status: number, error: string) => NextResponse.json({ error }, { status });

/** A published paper at the same university / board, year, set and language with nearly the same printed text
 *  (lib/dupes): the upload is that paper again. Reads only that university's papers of that year. */
async function sameAs(bodyId: string, year: number, variant: string, language: string, c: PaperContent): Promise<string | null> {
  const mine = pieces(textOf(JSON.stringify(c))); if (mine.size < 40) return null;
  const rows = await d1All<{ id: string; variant: string; language: string; content: string | null; text: string | null }>(
    `SELECT p.id, p.variant, p.language, p.content, t.text FROM papers p JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id
     LEFT JOIN paper_text t ON t.id = p.id WHERE g.body_id = ? AND p.year = ? AND p.published LIMIT 400`, [bodyId, year]);
  for (const r of rows) {
    const body = r.content ? textOf(r.content) : r.text || ""; const theirs = pieces(body);
    if (verdict({ id: "", body_id: bodyId, year, variant, language, pieces: mine.size }, { id: r.id, body_id: bodyId, year, variant: r.variant, language: r.language, pieces: theirs.size }, overlap(mine, theirs)) === "same") return r.id;
  }
  return null;
}

/** Where this student's latest published upload was filed: university and course (three small lookups by id). */
async function lastPlace(sb: Db, uid: string): Promise<{ body_id: string; program: string | null } | null> {
  const { data: p } = await sb.from("papers").select("subject_id").eq("uploaded_by", uid).eq("origin", "upload").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!p?.subject_id) return null;
  const { data: sj } = await sb.from("subjects").select("program_id").eq("id", p.subject_id).maybeSingle(); if (!sj?.program_id) return null;
  const { data: pr } = await sb.from("programs").select("body_id,name").eq("id", sj.program_id).maybeSingle(); if (!pr?.body_id) return null;
  return { body_id: String(pr.body_id), program: pr.name ? String(pr.name) : null };
}

