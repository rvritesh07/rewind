import "server-only";
import { d1Batch } from "@/lib/d1";
import { rateHit } from "@/lib/limits";
import { streamAnswer } from "./stream";
import type { Q } from "@/lib/aiServer";

// A question paper read into its questions by looking at the pages, not at the PDF's hidden text: that text loses minus
// signs, fractions and roots ("n − 7m" came out as "n ÷ m"), and every answer after it was wrong. One question a line,
// so the student can be told how many were found while it reads, and a broken line costs one question, not the paper.
const READ = `You are given an exam question paper (its PDF, or photos of its pages, in order). List every question in it, in order.
Reply with one JSON object per line and nothing else:
{"n":"1","section":"Section A","text":"full question text","marks":2,"options":["...","..."],"figure":true}
- Copy the wording and every number, sign and symbol exactly as printed. Look at the page itself: minus signs, powers, roots and fractions matter most.
- Write maths with ordinary characters: x², √2, π, −4, ≤, (1/cos θ), a/(b + c). No LaTeX.
- A question made of short sub-questions, each with its own options, is listed as separate questions: n = "1(a)", "1(b)", …, each with only its own text and options.
- Every other question is ONE line, with its main number only ("21", "36"): its parts (a), (b), (i), (ii) stay in its text, each on a new line (\\n).
- An "OR" choice stays in the same question, with "OR" on its own line between the two.
- A passage, case study or data that a question depends on goes in full at the start of that question's text.
- "options" only for multiple choice, without their letters. "marks" only if printed. "section" is the heading it stands under, only if there is one.
- "figure": true only when the question needs a diagram, graph, map or table printed beside it.
- If the paper prints each question twice (Hindi and English), list it once, in English; Hindi only when there is no English.
- Leave out instructions, headers, page numbers and answers. If there are no questions in it at all, reply with just {"none":true}.`;

/** One line of the reply → a question; anything else (a fence, half a line) → null. */
export function readLine(line: string, i: number): Q | null {
  let r: Record<string, unknown>; try { r = JSON.parse(line.trim().replace(/,$/, "")); } catch { return null; }
  const text = typeof r?.text === "string" ? r.text.trim() : ""; if (!text) return null;
  const options = Array.isArray(r.options) ? r.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 8) : [];
  const section = typeof r.section === "string" ? r.section.trim().slice(0, 60) : "";
  return { key: `t${i}`, n: String(r.n ?? i + 1).slice(0, 12), text: text.slice(0, 4000), ...(Number(r.marks) > 0 ? { marks: Number(r.marks) } : {}),
    ...(options.length > 1 ? { options } : {}), ...(r.figure === true ? { figure: true } : {}), ...(section ? { section } : {}) };
}

const SITE_DAY = 60; // new papers a day for the whole site, so reading can never run up a bill; after that the old way reads
/** The paper's questions, saved for the next student too. null: it couldn't be read this way now (the caller reads it
 *  the old way). [] : read, and there are no questions in it. */
export async function readByEye(id: string, files: { mime: string; data: string }[], found?: (n: number) => void): Promise<Q[] | null> {
  if (files.reduce((n, f) => n + f.data.length, 0) > 18_000_000) return null; // the model takes about 20 MB in one go
  if (!(await rateHit(["ai:read:all"], 86400, SITE_DAY).catch(() => false))) return null;
  const out: Q[] = []; let buf = "";
  const take = (line: string) => { const q = readLine(line, out.length); if (q && out.length < 150) { out.push(q); found?.(out.length); } };
  const r = await streamAnswer(READ, "List the questions.", (t) => { buf += t; let i: number; while ((i = buf.indexOf("\n")) >= 0) { take(buf.slice(0, i)); buf = buf.slice(i + 1); } }, 170_000, 0.1, { images: files, long: true });
  take(buf);
  if ("error" in r) { if (/empty answer \(STOP\)/.test(r.error)) return []; console.error("read by eye", id, r.error); return null; }
  if (r.cut) { console.error("read by eye: cut short", id, out.length); return null; }
  if (out.length) await d1Batch([{ sql: "INSERT INTO ai_questions (paper_id, questions, model) VALUES (?, ?, ?) ON CONFLICT(paper_id) DO UPDATE SET questions = excluded.questions, model = excluded.model, created_at = datetime('now')", params: [id, JSON.stringify(out), `v3:${r.model}:eye`] }])
    .catch((e) => console.error("read by eye: not saved", (e as Error).message));
  return out;
}
