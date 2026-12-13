import "server-only";
// One short AI look at a paper waiting in the Inbox: is it a real question paper (no answers), and which year, course
// and subject does it print? The course is picked from the board's own list, so it can't invent one. Text of the first
// pages when the PDF has it (cheap); otherwise the PDF itself (Gemini) or its first page as a picture (Cloudflare).
// lib/review/decide turns the answer into an action.
// A scanned paper goes up as one picture of its first page, never the whole PDF: the paper only has to be read from
// its first page, and a whole PDF spends the AI's free daily quota many times over for the same answer.
import type { AiRead, Opt } from "./decide";

const KEY = () => process.env.GEMINI_API_KEY || process.env.rewind_API_Key || process.env.REWIND_API_KEY;
const S = { type: "STRING" }, B = { type: "BOOLEAN" }, I = { type: "INTEGER" }, N = { type: "NUMBER" };
const SCHEMA = { type: "OBJECT", properties: { isQuestionPaper: B, hasAnswers: B, year: I, course: S, subject: S, code: S, confidence: N, note: S }, required: ["isQuestionPaper", "hasAnswers", "confidence", "note"] };

const prompt = (clues: string, programs: Opt[]) => `You check one Indian exam paper before it is filed on a website of previous-year question papers.
What the website already knows (from the link it was found under, may be wrong or missing):
${clues}

Courses / classes of this board (id: name):
${programs.slice(0, 400).map((p) => `${p.id}: ${p.name}`).join("\n") || "(none listed)"}

Answer from what is PRINTED on the paper, mainly its first page:
- isQuestionPaper: true only for an exam question paper. False for a syllabus, notice, timetable, result, admit card, answer key, model answers, solutions, notes, a book page, or a blank or unreadable file.
- hasAnswers: true if answers or solutions are included (answer key, worked answers, correct options marked). A choice such as "Answer not known" or "None of the above" is part of the question, not an answer.
- year: the year of the exam as printed ("March 2019" → 2019; "Dec 2018 / Jan 2019" → 2019). Omit it if no year is printed.
- course: the id from the list above that this paper belongs to, or "" if none fits. Pick a "(not listed yet)" course only when the paper prints that degree and no other course fits.
- subject: the subject or paper title as printed, without the paper code.
- code: the paper or course code as printed next to the title ("BPAE-144", "MMPC-019", "CC-5"), or "" if none.
- confidence: 0 to 1, how sure you are that year, course and subject are all right.
- note: one short sentence on what you saw.`;

let geminiOut = 0;
type Raw = { isQuestionPaper?: boolean; hasAnswers?: boolean; year?: number; course?: string; subject?: string; code?: string; confidence?: number; note?: string };
const toRead = (o: Raw, programs: Opt[]): AiRead => {
  const programId = o.course && programs.some((p) => p.id === o.course) ? o.course : null; // only ids from the list count
  return { isQuestionPaper: o.isQuestionPaper !== false, hasAnswers: !!o.hasAnswers, year: Number.isInteger(o.year) ? o.year! : null, programId,
    subject: (o.subject || "").trim() || null, code: (o.code || "").trim() || null, confidence: Math.max(0, Math.min(1, Number(o.confidence) || 0)), note: String(o.note || "").slice(0, 200) };
};

const once = <T>(f: () => Promise<T>) => { let p: Promise<T> | undefined; return () => (p ||= f()); }; // the picture is drawn at most once, however many models ask for it

/** Gemini first; when its free daily quota is used up (or it fails), the same question goes to the data service
 *  (POST /ai/read) with the text, or a picture of the first page. AI_FREE_ONLY keeps that second ask on free
 *  allowances too: the service tries Groq's free tier and stops there, rather than Cloudflare's paid models. */
export async function placeWithAI(input: { clues: string; programs: Opt[]; text?: string; page?: () => Promise<Uint8Array> }, budgetMs = 60_000): Promise<AiRead | { error: string; quota?: boolean }> {
  if (input.page) input = { ...input, page: once(input.page) };
  const g = geminiOut > Date.now() ? { error: "Gemini's free quota is used up for now", quota: true } : await placeWithGemini(input, budgetMs);
  if (!("error" in g)) return g;
  if (g.quota) geminiOut = Date.now() + 3600_000; // don't ask it again for an hour
  const c = await placeOnCloudflare(input).catch((e) => ({ error: `workers-ai: ${(e as Error).message}` }));
  return "error" in c ? { error: `${g.error} | ${c.error}`, quota: g.quota } : c;
}
async function placeOnCloudflare(input: { clues: string; programs: Opt[]; text?: string; page?: () => Promise<Uint8Array> }): Promise<AiRead | { error: string }> {
  const api = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
  const key = (process.env.DATA_SYNC_KEY || "").trim(); if (!key) return { error: "workers-ai: no key" };
  const images = !input.text && input.page ? [{ mime: "image/jpeg", data: Buffer.from(await input.page()).toString("base64") }] : [];
  if (!input.text && !images.length) return { error: "workers-ai: nothing to read" };
  const ask = `${prompt(input.clues, input.programs)}
Reply with ONLY one JSON object with exactly these keys: {"isQuestionPaper": true, "hasAnswers": false, "year": 2023, "course": "", "subject": "", "code": "", "confidence": 0.9, "note": ""}`;
  const r = await fetch(`${api}/ai/read`, { method: "POST", signal: AbortSignal.timeout(90_000), headers: { "content-type": "application/json", "x-sync-key": key },
    body: JSON.stringify({ prompt: ask, images, text: input.text?.slice(0, 12_000), max_tokens: 600, free: !!process.env.AI_FREE_ONLY }) });
  const j = (await r.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!r.ok || !j.text) return { error: `workers-ai: ${j.error || `HTTP ${r.status}`}` };
  const a = j.text.indexOf("{"), b = j.text.lastIndexOf("}");
  try { return toRead(JSON.parse(j.text.slice(a, b + 1)) as Raw, input.programs); } catch { return { error: "workers-ai: answer was not JSON" }; }
}
async function placeWithGemini(input: { clues: string; programs: Opt[]; text?: string; page?: () => Promise<Uint8Array> }, budgetMs: number): Promise<AiRead | { error: string; quota?: boolean }> {
  const key = KEY(); if (!key) return { error: "no AI key set", quota: true };
  const parts: object[] = [];
  if (input.text) parts.push({ text: `The paper's text (first pages):\n${input.text.slice(0, 12_000)}` });
  else if (input.page) parts.push({ inline_data: { mime_type: "image/jpeg", data: Buffer.from(await input.page()).toString("base64") } });
  else return { error: "nothing to read" };
  parts.push({ text: prompt(input.clues, input.programs) });
  const deadline = Date.now() + budgetMs; const errs: string[] = []; let quota = false;
  for (const m of [...new Set([process.env.GEMINI_MODEL, "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-latest"].filter(Boolean) as string[])]) {
    const left = deadline - Date.now(); if (left < 5000) break;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), Math.min(left, 45_000));
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", signal: ctl.signal, cache: "no-store",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, maxOutputTokens: 1024, thinkingConfig: { thinkingLevel: "low" } } }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const msg = `${m}: ${j?.error?.message || `HTTP ${r.status}`}`; errs.push(msg);
        if (r.status === 429 || /quota|exhaust/i.test(msg)) quota = true;
        if (r.status === 401 || r.status === 403) break;
        continue;
      }
      const txt = (j?.candidates?.[0]?.content?.parts || []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text || "").join("");
      return toRead(JSON.parse(txt) as Raw, input.programs);
    } catch (e) { errs.push(`${m}: ${(e as Error).name === "AbortError" ? "took too long" : (e as Error).message}`); }
    finally { clearTimeout(t); }
  }
  return { error: errs.join(" | ") || "no model answered", quota: quota && errs.every((e) => /quota|exhaust|429|rate/i.test(e)) };
}
