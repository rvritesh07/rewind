// The AI reviewer: works through the admin Inbox ("Papers to check") so one person doesn't have to. Students' uploads
// first, then papers the crawler found on official websites. For each it asks the AI what the paper itself prints
// (lib/review/place) and applies the rule book (lib/review/decide):
//   publish — the paper agrees with the guess, or fills the gap (year, course) the guess left
//   reject  — not a question paper, or it has answers
//   skip    — the same paper is already on the site
//   keep    — anything unclear stays in the Inbox, with the AI's note in front of the old reason
// Every decision says "AI" in its reason, so the Inbox's "Done by AI" list can show it and undo it.
//   DATA_SYNC_KEY=… GEMINI_API_KEY=… node --conditions=react-server --import tsx scripts/ai-review.ts [max] [--dry]
// --dry: decides but changes nothing; the decisions go to ai-review-report.json either way. SAMPLE=1 picks Inbox papers at random
// (for a dry run that shows a mix of websites).
import { writeFileSync } from "node:fs";
import type { Db } from "@/lib/coreDb";
import { coreClient } from "../lib/coreDb";
import { d1All, d1JobStop, d1One } from "../lib/d1";
import { pdfLines } from "../lib/rebuild/extract";
import { decide, withStandard, type Decision, type Opt } from "../lib/review/decide";
import { placeWithAI } from "../lib/review/place";
import { CLASH } from "../lib/review/crossCheck";
import { firstPageThumb } from "../lib/crawler/pdfsplit";
import type { PaperContent } from "../lib/rebuild/types";
import { readFile } from "./siteFiles";

const args = process.argv.slice(2);
const DRY = args.includes("--dry");
const MAX = Number(args.find((a) => /^\d+$/.test(a)) || 200);
const deadline = Date.now() + 45 * 60_000;
const sb: Db = coreClient(null); // the D1 tables, through the same client the site uses

type Item = { id: string; source_id: string | null; url: string; link_text: string | null; row_text: string | null; heading: string | null; reason: string | null;
  suggested: string; file_path: string | null; file_size: number | null; content: string | null; uploaded_by: string | null; created_at: string };
type Guess = { body_id?: string | null; program_id?: string | null; program_name?: string | null; subject_id?: string | null; subject_name?: string | null; year?: number | null; variant?: string; language?: string };
type Source = { id: string; name: string; body_id: string; default_language: string; auto_create_subjects: number };

const memo = new Map<string, unknown>();
const cached = async <T>(k: string, f: () => Promise<T>): Promise<T> => { if (!memo.has(k)) memo.set(k, await f()); return memo.get(k) as T; };
const programsOf = (bodyId: string) => cached(`p:${bodyId}`, () => d1All<Opt>("SELECT id, name FROM programs WHERE body_id = ? AND active ORDER BY name", [bodyId]));
const subjectsOf = (programId: string) => cached(`s:${programId}`, () => d1All<Opt>("SELECT id, name FROM subjects WHERE program_id = ? AND active", [programId]));
const bodyName = (bodyId: string) => cached(`b:${bodyId}`, async () => (await d1One<{ name: string }>("SELECT name FROM bodies WHERE id = ?", [bodyId]))?.name || "");
const COLS = "id, source_id, url, link_text, row_text, heading, reason, suggested, file_path, file_size, content, uploaded_by, created_at";
const now = () => new Date().toISOString();

(async () => {
  const stop = DRY ? null : await d1JobStop(); // its decisions are D1 writes: wait for tomorrow past the jobs' share
  if (stop) { console.log(`Not today: ${stop}`); process.exit(0); }
  // not yet looked at by the AI ("AI checked" = it looked and left it for a person)
  // a student's details that the paper contradicts are for a person to settle (app/api/upload)
  // "course not in this board's list" (the old wording): looked at again once, now that standard courses can be added
  const fresh = `status = 'review' AND (reason IS NULL OR reason LIKE 'AI checked: course not in this board%' OR (reason NOT LIKE 'AI checked%' AND reason NOT LIKE '${CLASH}%'))`;
  const students = await d1All<Item>(`SELECT ${COLS} FROM crawl_items WHERE ${fresh} AND uploaded_by IS NOT NULL ORDER BY created_at LIMIT ?`, [Math.min(MAX, 50)]);
  const found = await d1All<Item>(`SELECT ${COLS} FROM crawl_items WHERE ${fresh} AND uploaded_by IS NULL AND source_id IS NOT NULL ORDER BY ${process.env.SAMPLE ? "random()" : "created_at"} LIMIT ?`, [Math.max(0, MAX - students.length)]);
  const sources = new Map((await d1All<Source>("SELECT id, name, body_id, default_language, auto_create_subjects FROM crawl_sources")).map((s) => [s.id, s]));
  console.log(`${DRY ? "DRY RUN — nothing is changed. " : ""}${students.length} student uploads, ${found.length} papers from websites`);

  const report: object[] = []; const tally: Record<string, number> = {};
  const save = () => writeFileSync(process.env.REPORT || "ai-review-report.json", JSON.stringify({ dry: DRY, at: now(), tally, items: report }, null, 2));
  for (const it of [...students, ...found]) {
    if (Date.now() > deadline) { console.log("out of time; the rest next run"); break; }
    const g = JSON.parse(it.suggested || "{}") as Guess;
    const src = it.source_id ? sources.get(it.source_id) : undefined;
    const bodyId = src?.body_id || g.body_id || null;
    const title = (it.row_text?.split(" · ")[0] || it.link_text || it.url.split("/").pop() || "").slice(0, 160);
    const out = (d: Decision | { action: "left"; why: string }, extra: object = {}) => {
      tally[d.action] = (tally[d.action] || 0) + 1;
      report.push({ id: it.id, from: src?.name || "student upload", title, was: it.reason, guess: { year: g.year, course: g.program_name || g.program_id, subject: g.subject_name || g.subject_id }, ...d, ...extra });
      console.log(`${d.action.padEnd(7)} ${title} — ${d.why}`);
      save(); // after every item, so a run cut short still leaves its report
    };
    // what a person must sort out anyway: no board known, a poor retype, or nothing to read
    const content = it.content ? (JSON.parse(it.content) as PaperContent) : null;
    if (!bodyId) { out({ action: "left", why: "board / university not known" }); continue; }
    if (content && (content.quality?.garbled || (content.quality?.score ?? 100) < 70 || /busy/i.test(it.reason || ""))) { out({ action: "left", why: "the typed copy needs a person (quality or reader busy)" }); continue; }
    if (!content && !it.file_path) { out({ action: "left", why: "no file" }); continue; }

    const programs = withStandard(await programsOf(bodyId));
    const clues = [`Board / university: ${await bodyName(bodyId)}`, it.heading && `Heading on the website: ${it.heading}`, `Link text: ${title}`,
      g.year && `Guessed year: ${g.year}`, (g.program_name || g.program_id) && `Guessed course: ${g.program_name || programs.find((p) => p.id === g.program_id)?.name || ""}`,
      (g.subject_name || g.subject_id) && `Guessed subject: ${g.subject_name || ""}`].filter(Boolean).join("\n");
    let text: string | undefined; let page: (() => Promise<Uint8Array>) | undefined;
    if (content) { // a student's upload: the AI already typed it out; its header and first questions are enough
      text = [content.title, content.meta && JSON.stringify(content.meta), ...(content.instructions || []).slice(0, 3),
        ...content.sections.flatMap((s) => [s.title, ...s.questions.slice(0, 4).map((q) => `${q.n}. ${q.text}`)])].filter(Boolean).join("\n").slice(0, 6000);
    } else {
      try {
        const bytes = await readFile(sb, it.file_path!);
        try { const { lines } = await pdfLines(bytes); const first = lines.filter((l) => l.page <= 2).map((l) => l.text).join("\n"); if (first.replace(/\s/g, "").length >= 300) text = first; } catch { /* scanned: send the PDF */ }
        // scanned: one picture of the first page, which is all the AI is asked to read (lib/review/place)
        if (!text) { if (bytes.length > 60 * 1024 * 1024) { out({ action: "left", why: "scanned PDF too large to open" }); continue; } page = () => firstPageThumb(bytes, 1400); }
      } catch (e) { out({ action: "left", why: `could not open the file: ${(e as Error).message}` }); continue; }
    }
    const ai = await placeWithAI({ clues, programs, text, page });
    if ("error" in ai) {
      if (ai.quota && (process.env.AI_FREE_ONLY || /workers-ai: (HTTP 429|.*(limit|quota|neuron))/i.test(ai.error))) { console.log(`AI limits reached for today (${ai.error}); the rest next run`); break; }
      out({ action: "left", why: `AI error: ${ai.error.slice(0, 150)}` }); continue;
    }
    // the paper it looked like, for the "same paper?" question
    const likeId = /\/paper\/([0-9a-f-]{36})/.exec(it.reason || "")?.[1];
    const like = likeId ? await d1One<{ id: string; subject: string; year: number }>("SELECT p.id, s.name AS subject, p.year FROM papers p JOIN subjects s ON s.id = p.subject_id WHERE p.id = ?", [likeId]) : null;
    for (const p of [g.program_id, ai.programId]) if (p && !p.startsWith("new:")) await subjectsOf(p);
    const d = decide(g, ai, { subjectsOf: (p) => (memo.get(`s:${p}`) as Opt[]) || [], canCreateSubject: content ? true : !!src?.auto_create_subjects, like, nowYear: new Date().getFullYear() });
    const aiSaw = { ai: { year: ai.year, course: programs.find((p) => p.id === ai.programId)?.name || null, subject: ai.subject, confidence: ai.confidence } };
    if (DRY) { out(d, d.action === "publish" ? { ...aiSaw, course: programs.find((p) => p.id === d.program_id)?.name } : aiSaw); continue; }
    try { await apply(it, g, src, content, d, bodyId); out(d, aiSaw); }
    catch (e) { out({ action: "left", why: `could not save: ${(e as Error).message}` }); }
    await new Promise((r) => setTimeout(r, 1500)); // stay under the AI's per-minute limit
  }
  save(); console.log(JSON.stringify(tally));
  process.exit(0); // open database connections would otherwise keep the job waiting
})().catch((e) => { console.error(e); process.exit(1); });

async function apply(it: Item, g: Guess, src: Source | undefined, content: PaperContent | null, d: Decision, bodyId: string) {
  const tag = (s: string) => s.slice(0, 300);
  if (d.action === "keep") { await sb.from("crawl_items").update({ reason: tag(`AI checked: ${d.why} · ${it.reason || ""}`), updated_at: now() }).eq("id", it.id); return; }
  if (d.action === "reject" || d.action === "skip") { // the file is kept, so "Undo" in the Inbox can bring it back
    await sb.from("crawl_items").update({ status: d.action === "reject" ? "rejected" : "skipped", reason: tag(`AI: ${d.why}`), updated_at: now() }).eq("id", it.id); return;
  }
  if (d.action !== "publish") return;
  if (d.program_id.startsWith("new:")) { // a standard course the university didn't have yet: add it (or find the one another run just added)
    const name = d.program_id.slice(4);
    const have = await d1One<{ id: string }>("SELECT id FROM programs WHERE body_id = ? AND name = ?", [bodyId, name]);
    const level = /^M(?!BBS)|^LLM/.test(name) ? "pg" : "ug";
    let id = have?.id;
    if (!id) { const r = await sb.from("programs").insert({ body_id: bodyId, name, level, sort: 50, active: true }).select("id").single(); if (r.error) throw new Error(r.error.message); id = (r.data as { id: string }).id; }
    d = { ...d, program_id: id };
    memo.delete(`p:${bodyId}`);
  }
  let subject_id = d.subject_id;
  if (!subject_id) {
    const { data, error } = await sb.from("subjects").upsert({ program_id: d.program_id, name: d.subject_name }, { onConflict: "program_id,name" }).select("id").single();
    if (error) throw new Error(error.message); subject_id = data.id; memo.delete(`s:${d.program_id}`);
  }
  const fields = content
    ? { content, origin: "upload", verified: false, uploaded_by: it.uploaded_by, ...(it.file_path ? { file_path: it.file_path, file_size: it.file_size } : {}) }
    : { file_path: it.file_path, file_size: it.file_size, source_url: it.url, source_id: it.source_id };
  const { data: paper, error } = await sb.from("papers").insert({ subject_id, year: d.year, variant: g.variant || "Main exam", language: g.language || src?.default_language || "English", published: true, ...fields }).select("id").single();
  if (error?.code === "23505") { await sb.from("crawl_items").update({ status: "skipped", reason: "AI: already on the site", updated_at: now() }).eq("id", it.id); return; }
  if (error) throw new Error(error.message);
  await sb.from("crawl_items").update({ status: "published", paper_id: paper.id, reason: tag(`AI published: ${d.why}`), suggested: { ...g, program_id: d.program_id, subject_id, year: d.year }, updated_at: now() }).eq("id", it.id);
}
