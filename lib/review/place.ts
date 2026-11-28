import "server-only";
// One short AI look at a paper waiting in the Inbox: is it a real question paper (no answers), and which year, course
// and subject does it print? The course is picked from the board's own list, so it can't invent one. Text of the first
// pages when the PDF has it (cheap); otherwise the PDF itself. lib/review/decide turns the answer into an action.
import type { AiRead, Opt } from "./decide";

const KEY = () => process.env.GEMINI_API_KEY || process.env.rewind_API_Key || process.env.REWIND_API_KEY;
const S = { type: "STRING" }, B = { type: "BOOLEAN" }, I = { type: "INTEGER" }, N = { type: "NUMBER" };
const SCHEMA = { type: "OBJECT", properties: { isQuestionPaper: B, hasAnswers: B, year: I, course: S, subject: S, confidence: N, note: S }, required: ["isQuestionPaper", "hasAnswers", "confidence", "note"] };

const prompt = (clues: string, programs: Opt[]) => `You check one Indian exam paper before it is filed on a website of previous-year question papers.
What the website already knows (from the link it was found under, may be wrong or missing):
${clues}

Courses / classes of this board (id: name):
${programs.slice(0, 400).map((p) => `${p.id}: ${p.name}`).join("\n") || "(none listed)"}

Answer from what is PRINTED on the paper, mainly its first page:
- isQuestionPaper: true only for an exam question paper. False for a syllabus, notice, timetable, result, admit card, answer key, model answers, solutions, notes, a book page, or a blank or unreadable file.
- hasAnswers: true if answers or solutions are included (answer key, worked answers, correct options marked). A choice such as "Answer not known" or "None of the above" is part of the question, not an answer.
- year: the year of the exam as printed ("March 2019" → 2019; "Dec 2018 / Jan 2019" → 2019). Omit it if no year is printed.
- course: the id from the list above that this paper belongs to, or "" if none fits.
- subject: the subject or paper title as printed, without the paper code.
- confidence: 0 to 1, how sure you are that year, course and subject are all right.
- note: one short sentence on what you saw.`;

export async function placeWithAI(input: { clues: string; programs: Opt[]; text?: string; pdf?: Uint8Array }, budgetMs = 60_000): Promise<AiRead | { error: string; quota?: boolean }> {
  const key = KEY(); if (!key) return { error: "no AI key set" };
  const parts: object[] = [];
  if (input.text) parts.push({ text: `The paper's text (first pages):\n${input.text.slice(0, 12_000)}` });
  else if (input.pdf) parts.push({ inline_data: { mime_type: "application/pdf", data: Buffer.from(input.pdf).toString("base64") } });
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
      const o = JSON.parse(txt) as { isQuestionPaper?: boolean; hasAnswers?: boolean; year?: number; course?: string; subject?: string; confidence?: number; note?: string };
      const programId = o.course && input.programs.some((p) => p.id === o.course) ? o.course : null; // only ids from the list count
      return { isQuestionPaper: o.isQuestionPaper !== false, hasAnswers: !!o.hasAnswers, year: Number.isInteger(o.year) ? o.year! : null, programId,
        subject: (o.subject || "").trim() || null, confidence: Math.max(0, Math.min(1, Number(o.confidence) || 0)), note: String(o.note || "").slice(0, 200) };
    } catch (e) { errs.push(`${m}: ${(e as Error).name === "AbortError" ? "took too long" : (e as Error).message}`); }
    finally { clearTimeout(t); }
  }
  return { error: errs.join(" | ") || "no model answered", quota: quota && errs.every((e) => /quota|exhaust|429|rate/i.test(e)) };
}
