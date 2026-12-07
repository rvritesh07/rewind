import "server-only";
// AI reading of a question paper (Google Gemini). Given page photos/scans (or the PDF's text), it returns the paper
// as structured data: sections → questions → sub-questions (i)(ii)… → options (a)(b)(c)(d), marks as printed,
// and what the paper says about itself (board/university, course, semester, subject, code, year).
// Without GEMINI_API_KEY the caller falls back to the rule-based reader. When Gemini can't answer (its free daily quota
// runs out fast), the paper is read by the vision model on Cloudflare Workers AI instead (no daily cap, paid per use).
import type { Figure, PaperContent, PaperMeta, Part, Question, Section } from "./types";
import { dataFetch } from "@/lib/dataFetch";
import { syncKey } from "@/lib/d1";

const KEY = () => process.env.GEMINI_API_KEY || process.env.rewind_API_Key || process.env.REWIND_API_KEY;
export const aiEnabled = () => Boolean(KEY());

const S = { type: "STRING" }, N = { type: "NUMBER" }, I = { type: "INTEGER" }, B = { type: "BOOLEAN" };
const OPTS = { type: "ARRAY", items: S };
const FIGS = { type: "ARRAY", items: { type: "OBJECT", properties: { page: I, box: { type: "ARRAY", items: N }, caption: S }, required: ["page", "box"] } };
const PART = { type: "OBJECT", properties: { n: S, text: S, marks: N, options: OPTS, figures: FIGS }, required: ["n", "text"] };
const SCHEMA = {
  type: "OBJECT",
  properties: {
    isQuestionPaper: B,
    meta: { type: "OBJECT", properties: { board: S, university: S, course: S, semester: S, subject: S, paperCode: S, year: I, examName: S } },
    title: S, code: S, time: S, maxMarks: I, language: { type: "STRING", enum: ["en", "hi", "bi"] },
    instructions: { type: "ARRAY", items: S },
    sections: { type: "ARRAY", items: { type: "OBJECT", properties: {
      title: S, note: S, marks: N, marksText: S,
      questions: { type: "ARRAY", items: { type: "OBJECT", properties: {
        n: S, text: S, marks: N, marksText: S, options: OPTS, parts: { type: "ARRAY", items: PART }, figure: B, figures: FIGS,
        or: { type: "OBJECT", properties: { text: S, marks: N, options: OPTS, parts: { type: "ARRAY", items: PART }, figures: FIGS } },
      }, required: ["n", "text"] } },
    }, required: ["questions"] } },
  },
  required: ["isQuestionPaper", "sections"],
};

const PROMPT = `You are retyping an Indian exam question paper (school board, university, entrance or government exam) into structured data.
Rules:
- Copy the questions exactly as printed. Fix only obvious scan errors. Never add answers, hints or solutions. Never invent text.
- Keep the paper's own numbering: "n" is the printed number without brackets or dots ("1", "2", "Q3"). Sub-questions such as (i), (ii), (a), (b) that belong to one numbered question go in "parts" with "n" = "i", "ii", … as printed.
- MCQ options go in "options" in order, WITHOUT their labels: "(a) Data collection" → "Data collection". Options belong to the question or part they follow.
- Marks: "marks" is the number for that question; "marksText" keeps forms like "2×10=20". If marks are given per section ("Answer any four… 5×4=20"), put them on the section.
- A section's heading ("Section–A") goes in "title"; lines under it such as "Multiple choice questions (Compulsory)" or "Answer any two questions" go in "note".
- "OR" alternatives go in "or" of the question they replace.
- Figures: when a question, part or OR-alternative has a diagram, graph, circuit, map, chemical structure, geometric figure, picture or a table that is hard to type, set "figure" true and add it to "figures" on that question/part: "page" = the 1-based number of the page image it is on, "box" = [ymin, xmin, ymax, xmax] in 0–1000 coordinates of that page image, drawn tightly around the whole figure including its labels but not the question text. One entry per separate figure. Simple tables you can type cleanly may be typed instead.
- If the paper's text layer is also given, use it for exact wording and the page images for layout and figures.
- Leave out everything that is not the paper: page numbers, "(Turn over)", "Contd.", "P.T.O.", printer/paper codes repeated at the foot of pages (like "S241/8/8", "(P-500)"), watermarks, website names, stamps and handwriting.
- "instructions" are the general instructions to candidates, one per item.
- "title" is the paper's heading as printed (e.g. "BCA (Sem-VI) – Data Mining (603) DSE-03"). "meta" is what the paper itself states: board or university name, course/class (e.g. "BCA", "Class 12", "CGL Tier-I"), semester, subject name, paper code, exam year.
- Hindi stays in Devanagari. For bilingual papers keep both languages in the same field, English first.
- If the pages are not a question paper (notes, answer sheet, solutions, a book page), set isQuestionPaper false and return empty sections.`;

type AIFig = { page?: number; box?: number[]; caption?: string };
type AIPart = { n?: string; text?: string; marks?: number; options?: string[]; figures?: AIFig[] };
type AIQ = AIPart & { marksText?: string; parts?: AIPart[]; figure?: boolean; or?: { text?: string; marks?: number; options?: string[]; parts?: AIPart[]; figures?: AIFig[] } };
type AIOut = { isQuestionPaper?: boolean; meta?: PaperMeta; title?: string; code?: string; time?: string; maxMarks?: number; language?: "en" | "hi" | "bi"; instructions?: string[];
  sections?: Array<{ title?: string; note?: string; marks?: number; marksText?: string; questions?: AIQ[] }> };

const clean = (s?: string) => (s || "").replace(/\s+\n/g, "\n").replace(/[ \t]+/g, " ").trim();
const label = /^\s*(?:\(?\s*[a-dA-Dकखगघ1-4]\s*[).]|\[\s*[a-dA-D]\s*\])\s*/;
const opts = (o?: string[]) => { const x = (o || []).map((s) => clean(s).replace(label, "")).filter(Boolean); return x.length ? x : undefined; };
// Figure boxes as the AI gave them; the upload route cuts them out of the page images.
const figs = (f?: AIFig[]): Figure[] | undefined => { const x = (f || []).filter((y) => Number.isFinite(y.page) && Array.isArray(y.box) && y.box.length === 4 && y.box.every(Number.isFinite)).map((y) => ({ page: Number(y.page), box: y.box!.map(Number), ...(clean(y.caption) ? { caption: clean(y.caption) } : {}) })); return x.length ? x : undefined; };
const parts = (p?: AIPart[]): Part[] | undefined => { const x = (p || []).filter((y) => clean(y.text) || y.options?.length).map((y) => ({ n: clean(y.n).replace(/[().\s]/g, "") || "", text: clean(y.text), ...(y.marks ? { marks: y.marks } : {}), ...(opts(y.options) ? { options: opts(y.options) } : {}), ...(figs(y.figures) ? { figures: figs(y.figures) } : {}) })); return x.length ? x : undefined; };

function toContent(a: AIOut, pages: number): PaperContent {
  const sections: Section[] = (a.sections || []).map((s) => ({
    ...(clean(s.title) ? { title: clean(s.title) } : {}), ...(clean(s.note) ? { note: clean(s.note) } : {}),
    ...(s.marks ? { marks: s.marks } : {}), ...(clean(s.marksText) ? { marksText: clean(s.marksText) } : {}),
    questions: (s.questions || []).map((q): Question => ({
      n: clean(q.n).replace(/^Q\.?\s*/i, "").replace(/[().\s]/g, "") || "?", text: clean(q.text),
      ...(q.marks ? { marks: q.marks } : {}), ...(clean(q.marksText) ? { marksText: clean(q.marksText) } : {}),
      ...(opts(q.options) ? { options: opts(q.options) } : {}), ...(parts(q.parts) ? { parts: parts(q.parts) } : {}),
      ...(q.figure || figs(q.figures) ? { figure: true } : {}), ...(figs(q.figures) ? { figures: figs(q.figures) } : {}),
      ...(q.or && (clean(q.or.text) || q.or.parts?.length) ? { alt: { text: clean(q.or.text), ...(q.or.marks ? { marks: q.or.marks } : {}), ...(opts(q.or.options) ? { options: opts(q.or.options) } : {}), ...(parts(q.or.parts) ? { parts: parts(q.or.parts) } : {}), ...(figs(q.or.figures) ? { figures: figs(q.or.figures) } : {}) } } : {}),
    })).filter((q) => q.text || q.parts || q.options),
  })).filter((s) => s.questions.length);
  return { v: 1, by: "ai", title: clean(a.title) || undefined, code: clean(a.code) || undefined, time: clean(a.time) || undefined, maxMarks: a.maxMarks || undefined,
    instructions: (a.instructions || []).map(clean).filter(Boolean), sections, lang: a.language || "en", pages, meta: a.meta };
}

export type AIInput = { images?: Array<{ mime: string; data: string }>; text?: string; pages: number;
  /** page pictures for the fallback reader, when `images` is a PDF (Gemini reads PDFs, the fallback only pictures) */
  toImages?: () => Promise<Array<{ mime: string; data: string }>> };

// ---- The fallback: Cloudflare Workers AI (Gemma 4 vision), through the data service, which holds the AI binding.
// It has no answer schema like Gemini's, so the shape is spelled out.
const SHAPE = `
Reply with ONLY one JSON object, no other text, in this shape (leave out fields that don't apply):
{"isQuestionPaper": true, "meta": {"board": "", "university": "", "course": "", "semester": "", "subject": "", "paperCode": "", "year": 2024, "examName": ""},
 "title": "", "code": "", "time": "", "maxMarks": 70, "language": "en", "instructions": [""],
 "sections": [{"title": "", "note": "", "marks": 20, "marksText": "", "questions": [
   {"n": "1", "text": "", "marks": 2, "marksText": "", "options": [""], "figure": false, "figures": [{"page": 1, "box": [0, 0, 1000, 1000], "caption": ""}],
    "parts": [{"n": "i", "text": "", "marks": 1, "options": [""]}], "or": {"text": "", "marks": 2, "options": [""], "parts": []}}]}]}`;
// shortcut: per server, in memory: once Gemini says the quota is gone, skip it for an hour (a restart asks it again once)
let geminiOut = 0;
async function readOnCloudflare(input: AIInput, ms: number): Promise<{ out?: AIOut; model?: string; error?: string }> {
  const api = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    let images = (input.images || []).filter((im) => /^image\//.test(im.mime));
    if (!images.length && input.toImages) images = await input.toImages();
    if (!images.length && !input.text) return { error: "workers-ai: nothing it can read (no page pictures or text)" };
    const r = await dataFetch(`${api}/ai/read`, { method: "POST", signal: ctl.signal, cache: "no-store", headers: { "content-type": "application/json", "x-sync-key": await syncKey() },
      body: JSON.stringify({ prompt: PROMPT + SHAPE, images, text: input.text?.slice(0, 60_000), max_tokens: 12_000 }) });
    const j = (await r.json().catch(() => ({}))) as { text?: string; model?: string; error?: string };
    if (!r.ok || !j.text) return { error: `workers-ai: ${j.error || `HTTP ${r.status}`}` };
    const a = j.text.indexOf("{"), b = j.text.lastIndexOf("}");
    try { return { out: JSON.parse(j.text.slice(a, b + 1)) as AIOut, model: j.model }; } catch { return { error: "workers-ai: answer was not complete JSON" }; }
  } catch (e) { return { error: `workers-ai: ${(e as Error).name === "AbortError" ? "took too long" : (e as Error).message}` }; }
  finally { clearTimeout(t); }
}
export type AIResult = { content: PaperContent; isPaper: boolean; model: string } | { error: string };

// One Gemini call, streamed so the caller can show progress while the answer is being written.
async function call(model: string, key: string, parts: object[], ms: number, onText?: (t: string) => void, mr = true): Promise<{ status: number; error?: string; out?: AIOut }> {
  const cfg: Record<string, unknown> = { responseMimeType: "application/json", responseSchema: SCHEMA, maxOutputTokens: 32768, ...(mr ? { mediaResolution: "MEDIA_RESOLUTION_MEDIUM" } : {}) };
  const t0 = Date.now();
  cfg.thinkingConfig = /2\.5/.test(model) ? { thinkingBudget: 0 } : { thinkingLevel: "low" }; // reading a paper needs little reasoning; keeps it fast
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: cfg }), signal: ctl.signal, cache: "no-store" });
    if (!r.ok || !r.body) {
      const j = await r.json().catch(() => ({})); const msg: string = j?.error?.message || `HTTP ${r.status}`;
      if (mr && r.status === 400 && /media/i.test(msg)) { clearTimeout(t); return call(model, key, parts, ms - (Date.now() - t0), onText, false); } // older model without this setting
      return { status: r.status, error: `${model}: ${msg}` };
    }
    const rd = r.body.getReader(); const dec = new TextDecoder(); let buf = "", txt = "", finish = "", block = "";
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        try {
          const j = JSON.parse(line.slice(5)); const cand = j?.candidates?.[0];
          for (const p of cand?.content?.parts || []) if (!p.thought && p.text) txt += p.text;
          if (cand?.finishReason) finish = cand.finishReason; if (j?.promptFeedback?.blockReason) block = j.promptFeedback.blockReason;
          if (txt) onText?.(txt);
        } catch { /* partial line */ }
      }
    }
    if (!txt) return { status: 200, error: `${model}: empty answer (${finish || block || "unknown"})` };
    try { return { status: 200, out: JSON.parse(txt) as AIOut }; } catch { return { status: 200, error: `${model}: answer was cut off (${finish || "bad JSON"})` }; }
  } catch (e) { return { status: 0, error: `${model}: ${(e as Error).name === "AbortError" ? "took too long" : (e as Error).message}` }; }
  finally { clearTimeout(t); }
}

export async function readWithAI(input: AIInput, budgetMs = 240_000, onText?: (t: string) => void): Promise<AIResult> {
  const key = KEY(); if (!key) return { error: "no AI key set" };
  const deadline = Date.now() + budgetMs;
  // Fastest first: flash-lite writes a whole paper in seconds; the bigger models are the fallback when it is busy.
  const models = [...new Set([process.env.GEMINI_MODEL, "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.8-flash", "gemini-flash-latest"].filter(Boolean) as string[])];
  const parts: object[] = [];
  (input.images || []).forEach((im, i) => { parts.push({ text: `Page ${i + 1}:` }); parts.push({ inline_data: { mime_type: im.mime, data: im.data } }); });
  if (input.text) parts.push({ text: `The paper's text, line by line (page breaks marked):\n${input.text.slice(0, 120_000)}` });
  parts.push({ text: PROMPT });
  const errs: string[] = []; let quota = 0, tried = 0;
  const keep = Math.min(60_000, budgetMs * 0.4); // time left over for the Cloudflare fallback
  for (const m of Date.now() < geminiOut ? [] : models) {
    const left = deadline - keep - Date.now(); if (left < 8000) break;
    const r = await call(m, key, parts, Math.min(left, 90_000), onText); // a stuck model must not use up the whole wait
    if (r.out) return { content: toContent(r.out, input.pages), isPaper: r.out.isQuestionPaper !== false, model: m };
    errs.push(r.error!); tried++; if (r.status === 429) quota++;
    if (r.status === 400 && !/model|not found|not supported|mediaResolution|media_resolution/i.test(r.error || "")) break; // a bad request won't get better on another model
    if (r.status === 401 || r.status === 403) break;                                     // bad / restricted key
  }
  if (quota && quota >= tried - 1) geminiOut = Date.now() + 3600_000; // out of quota (one model may have failed otherwise)
  // Gemini couldn't do it: the vision model on Cloudflare (no daily cap)
  const left = deadline - Date.now();
  if (left > 15_000) {
    const c = await readOnCloudflare(input, left);
    if (c.out) return { content: toContent(c.out, input.pages), isPaper: c.out.isQuestionPaper !== false, model: c.model || "workers-ai" };
    errs.push(c.error!);
  }
  const error = errs.join(" | ") || "no model answered";
  console.error("AI read failed:", error);
  return { error };
}

// Health check for the admin: is the key set, which models does it see, and how long does one answer take?
export async function aiCheck(opt: { model?: string; long?: boolean } = {}) {
  const key = KEY(); if (!key) return { configured: false, ok: false, error: "No key found. Add GEMINI_API_KEY (or rewind_API_Key) as a secret on the Cloudflare worker (wrangler secret put), then redeploy." };
  const H = { "content-type": "application/json", "x-goog-api-key": key };
  let models: string[] = [];
  try { const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: H, cache: "no-store" }); const j = await r.json(); models = (j.models || []).map((m: { name: string }) => m.name.replace("models/", "")).filter((n: string) => /flash/.test(n)); } catch { /* ignore */ }
  const m = opt.model || process.env.GEMINI_MODEL || "gemini-3.8-flash"; const t0 = Date.now();
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 110_000);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: H, signal: ctl.signal, cache: "no-store",
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: opt.long ? "Write a JSON array of 40 short exam questions about computer science, each with 4 options. Output only JSON." : "Reply with the single word OK." }] }], generationConfig: { thinkingConfig: /2\.5/.test(m) ? { thinkingBudget: 0 } : { thinkingLevel: "low" } } }) });
    const j = await r.json().catch(() => ({}));
    const ms = Date.now() - t0;
    if (r.ok) return { configured: true, ok: true, model: m, ms, reply: (j?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("").trim().slice(0, 40), usage: j?.usageMetadata, flashModels: models };
    return { configured: true, ok: false, model: m, ms, error: j?.error?.message || `HTTP ${r.status}`, flashModels: models };
  } catch (e) { return { configured: true, ok: false, model: m, ms: Date.now() - t0, error: (e as Error).message, flashModels: models }; }
  finally { clearTimeout(t); }
}

// ---------- Figure finder ----------
// The full-paper read is good at text but loose with picture positions (and sometimes the page number).
// So each page is looked at on its own, with a single short task: where are the drawings, and which question owns each.
export type FoundFigure = { page: number; box: number[]; question: string; caption?: string };
const FIG_SCHEMA = { type: "OBJECT", properties: { figures: { type: "ARRAY", items: { type: "OBJECT", properties: {
  question: S, box_2d: { type: "ARRAY", items: I }, caption: S }, required: ["question", "box_2d"] } } }, required: ["figures"] };
const FIG_PROMPT = `This image is ONE page of a printed exam question paper.
Find every drawn figure on it: diagrams, graphs, trees, networks, circuits, flowcharts, geometric figures, maps, chemical structures, pictures, and tables drawn as grids.
Do NOT include ordinary lines of text, question text, headings, page numbers, stamps, signatures or handwritten marks.
For each figure return:
- box_2d: [ymin, xmin, ymax, xmax] normalised to 0-1000 for this image, tightly around the whole figure including its labels and numbers;
- question: the printed number of the question it belongs to, e.g. "11" or "4" (usually the nearest question number above it). Use "" if unknown;
- caption: a printed caption such as "Fig. 1", if any.
Return {"figures": []} if the page has no figures.`;

async function askFigures(model: string, key: string, img: { mime: string; data: string }, ms: number): Promise<{ list?: Array<{ question?: string; box_2d?: number[]; caption?: string }>; error?: string; status: number }> {
  const cfg: Record<string, unknown> = { responseMimeType: "application/json", responseSchema: FIG_SCHEMA, maxOutputTokens: 2048, mediaResolution: "MEDIA_RESOLUTION_HIGH",
    thinkingConfig: /2\.5/.test(model) ? { thinkingBudget: 0 } : { thinkingLevel: "low" } };
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const body = (c: object) => JSON.stringify({ contents: [{ role: "user", parts: [{ inline_data: { mime_type: img.mime, data: img.data } }, { text: FIG_PROMPT }] }], generationConfig: c });
    let r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: body(cfg), signal: ctl.signal, cache: "no-store" });
    if (r.status === 400) { const { mediaResolution: _m, ...rest } = cfg; r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: body(rest), signal: ctl.signal, cache: "no-store" }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { status: r.status, error: j?.error?.message || `HTTP ${r.status}` };
    const txt = (j?.candidates?.[0]?.content?.parts || []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text || "").join("");
    return { status: 200, list: (JSON.parse(txt || "{}").figures || []) };
  } catch (e) { return { status: 0, error: (e as Error).message }; }
  finally { clearTimeout(t); }
}

// Looks at every page (in parallel) and returns the figures found, page numbers 1-based. null = the finder couldn't run.
export async function findFigures(images: Array<{ mime: string; data: string }>, budgetMs = 60_000): Promise<FoundFigure[] | null> {
  const key = KEY(); if (!key || !images.length) return null;
  const models = [...new Set([process.env.GEMINI_FIG_MODEL, "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash"].filter(Boolean) as string[])];
  const deadline = Date.now() + budgetMs;
  const perPage = await Promise.all(images.map(async (img, i) => {
    for (const m of models) {
      const left = deadline - Date.now(); if (left < 4000) break;
      const r = await askFigures(m, key, img, Math.min(left, 45_000));
      if (r.list) return r.list.map((f) => ({ page: i + 1, box: (f.box_2d || []).map(Number), question: String(f.question || "").trim(), ...(f.caption ? { caption: String(f.caption) } : {}) }));
      if (r.status === 401 || r.status === 403) return null;
    }
    return null;
  }));
  if (perPage.every((p) => p === null)) return null;
  return perPage.flatMap((p) => p || []).filter((f) => f.box.length === 4 && f.box.every(Number.isFinite));
}
