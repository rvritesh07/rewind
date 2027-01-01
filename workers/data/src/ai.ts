// "Solve with AI": step-by-step answers to the questions of a paper, made by free open models and saved in D1, so each
// question is answered once and every later student gets the saved answer instantly.
// Models, in order: gpt-oss-120b on Groq (free, fast) → the same model on Cloudflare Workers AI (free daily allowance)
// → the smaller gpt-oss-20b on each. Only the website talks to these endpoints (x-sync-key); students never call them.
import { clustered, cutOptions, merge, startsLate } from "./merge";
type Row = Record<string, unknown>;
export interface AiEnv { DB: D1Database; AI?: { run(model: string, input: unknown): Promise<unknown> }; GROQ_API_KEY?: string }

const V = 3; // bump when the prompt changes enough that saved answers should be made again (3: Markdown answer keys, {md})
const DAILY_CAP = 4000; // new answers per day for the whole site — a safety net for the free allowances

let ready = false;
export async function ensure(db: D1Database) {
  if (ready) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS ai_questions (paper_id TEXT PRIMARY KEY, questions TEXT NOT NULL, model TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))"),
    db.prepare("CREATE TABLE IF NOT EXISTS ai_answers (paper_id TEXT NOT NULL, qkey TEXT NOT NULL, v INTEGER NOT NULL, answer TEXT NOT NULL, model TEXT, reports INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (paper_id, qkey))"),
    db.prepare("CREATE TABLE IF NOT EXISTS ai_daily (day TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0)"),
    db.prepare("CREATE TABLE IF NOT EXISTS ai_jobs (paper_id TEXT PRIMARY KEY, kind TEXT NOT NULL, total INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))"),
    db.prepare("CREATE TABLE IF NOT EXISTS ai_parts (paper_id TEXT NOT NULL, idx INTEGER NOT NULL, data TEXT NOT NULL, result TEXT, model TEXT, tries INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (paper_id, idx))"),
  ]);
  ready = true;
}

type Msg = { role: "system" | "user"; content: string };
const MODELS: { name: string; via: "groq" | "cf"; id: string }[] = [
  { name: "gpt-oss-120b", via: "groq", id: "openai/gpt-oss-120b" },
  { name: "gpt-oss-120b", via: "cf", id: "@cf/openai/gpt-oss-120b" },
  { name: "gpt-oss-20b", via: "groq", id: "openai/gpt-oss-20b" },
  { name: "gpt-oss-20b", via: "cf", id: "@cf/openai/gpt-oss-20b" },
];

// Pull the text out of whatever shape a Workers AI model answers in (chat or "responses" style).
function cfText(r: unknown): string {
  const o = r as Row;
  if (typeof o?.response === "string") return o.response;
  if (typeof o?.output_text === "string") return o.output_text;
  const ch = (o?.choices as Row[] | undefined)?.[0]?.message as Row | undefined; if (typeof ch?.content === "string") return ch.content;
  const out = (o?.output as Row[] | undefined) || [];
  for (const item of out) if (item.type === "message") for (const c of (item.content as Row[]) || []) if (typeof c.text === "string") return c.text;
  return "";
}

/** Chatty replies (Instagram): the model that jokes best in Hinglish, well under 0.1 US cents a call; null when it can't answer (ask() is the way out). */
export async function chatty(env: AiEnv, msgs: Msg[], temperature: number): Promise<Row | null> {
  if (!env.AI) return null;
  const run = env.AI.run("@cf/deepseek-ai/deepseek-v4.1-flash-1214", { messages: msgs, max_tokens: 3000, temperature, response_format: { type: "json_object" } }).then(cfText); // without the format it often answers in plain text
  return parse(await Promise.race([run, new Promise<string>((r) => setTimeout(() => r(""), 25_000))]).catch(() => ""));
}

/** Writing the marketing emails (the website's lib/mailWriter): the same model, with time and room to think. */
export async function write(env: AiEnv, a: { system?: string; user?: string; temperature?: number }) {
  if (!env.AI) throw new Error("no AI binding");
  const msgs: Msg[] = [{ role: "system", content: String(a.system || "").slice(0, 12_000) }, { role: "user", content: String(a.user || "").slice(0, 16_000) }];
  const data = parse(cfText(await env.AI.run("@cf/deepseek-ai/deepseek-v4.1-flash-1214", { messages: msgs, max_tokens: 9000, temperature: Math.min(1, Math.max(0, Number(a.temperature) || 0)), response_format: { type: "json_object" } })));
  if (!data) throw new Error("no usable answer"); return { data };
}

/** Ask the models in order until one gives usable JSON. */
// Background jobs (the crawler naming the papers in a combined PDF) ask a simple question many times a day: they use the
// smaller model with little reasoning, and Cloudflare's paid model only up to a daily count (BG_DAILY), so the jobs can
// never run the bill (or the Workers spend cap that keeps the website up) out. Students' requests are never capped.
const BG_DAILY = 1500;
let budgetTable = false;
async function bgAllowed(env: AiEnv, kind: string): Promise<boolean> {
  try {
    if (!budgetTable) { await env.DB.prepare("CREATE TABLE IF NOT EXISTS ai_budget (day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind))").run(); budgetTable = true; }
    const r = await env.DB.prepare("INSERT INTO ai_budget (day, kind, n) VALUES (?, ?, 1) ON CONFLICT (day, kind) DO UPDATE SET n = n + 1 RETURNING n").bind(new Date().toISOString().slice(0, 10), kind).first<{ n: number }>();
    return (r?.n ?? 0) <= BG_DAILY;
  } catch { return true; } // the counter itself failing must not stop anything
}
// A model that hasn't answered in this long is given up on and the next one is tried. Without a deadline one slow
// Groq request held the whole answer open until the platform killed it, and the student just watched it spin.
const WAIT = (bg?: string) => (bg ? 90_000 : 28_000);
export async function ask(env: AiEnv, msgs: Msg[], maxTokens: number, bg?: string): Promise<{ data: Row; model: string }> {
  // "low" for a student waiting: these are exam answers, and the extra reasoning mostly bought seconds, not marks
  const errs: string[] = []; const effort = "low";
  for (const m of bg ? MODELS.filter((x) => !(x.via === "cf" && x.name === "gpt-oss-120b")) : MODELS) {
    try {
      let text = "";
      if (m.via === "groq") {
        if (!env.GROQ_API_KEY) continue;
        const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST", headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, "content-type": "application/json" }, signal: AbortSignal.timeout(WAIT(bg)),
          body: JSON.stringify({ model: m.id, messages: msgs, temperature: 0.2, max_completion_tokens: maxTokens, reasoning_effort: effort, response_format: { type: "json_object" } }),
        });
        if (!r.ok) { errs.push(`${m.via}/${m.name} ${r.status}`); continue; }
        const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
        text = j.choices?.[0]?.message?.content || "";
      } else {
        if (!env.AI) continue;
        if (bg && !(await bgAllowed(env, bg))) { errs.push("cf: today's background allowance is used"); continue; }
        text = cfText(await env.AI.run(m.id, { instructions: msgs[0].content, input: msgs[1].content, reasoning: { effort } }));
      }
      const data = parse(text);
      if (data) return { data, model: `${m.name}@${m.via}` };
      errs.push(`${m.via}/${m.name} bad json`);
    } catch (e) { errs.push(`${m.via}/${m.name} ${(e as Error).message.slice(0, 80)}`); }
  }
  throw new Error(`no model answered: ${errs.join("; ")}`);
}
/** Ask the models in order for plain text (a Markdown answer). */
async function askText(env: AiEnv, msgs: Msg[], maxTokens: number, freeOnly = false): Promise<{ text: string; model: string }> {
  const errs: string[] = [];
  // freeOnly: Groq's free tier only. Workers AI bills past its small daily allowance, and a job that is meant to
  // cost nothing should stop rather than quietly start spending.
  for (const m of (freeOnly ? MODELS.filter((x) => x.via === "groq") : MODELS)) {
    try {
      let text = "";
      if (m.via === "groq") {
        if (!env.GROQ_API_KEY) continue;
        const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST", headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, "content-type": "application/json" }, signal: AbortSignal.timeout(WAIT()),
          body: JSON.stringify({ model: m.id, messages: msgs, temperature: 0.2, max_completion_tokens: maxTokens, reasoning_effort: "low" }),
        });
        if (!r.ok) { errs.push(`${m.via}/${m.name} ${r.status}`); continue; }
        const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
        text = j.choices?.[0]?.message?.content || "";
      } else {
        if (!env.AI) continue;
        text = cfText(await env.AI.run(m.id, { instructions: msgs[0].content, input: msgs[1].content, reasoning: { effort: "low" } }));
      }
      if (text.trim()) return { text, model: `${m.name}@${m.via}` };
      errs.push(`${m.via}/${m.name} empty`);
    } catch (e) { errs.push(`${m.via}/${m.name} ${(e as Error).message.slice(0, 80)}`); }
  }
  throw new Error(`no model answered: ${errs.join("; ")}`);
}
function parse(t: string): Row | null {
  if (!t) return null; const s = t.indexOf("{"), e = t.lastIndexOf("}");
  if (s < 0 || e <= s) return null;
  try { return JSON.parse(t.slice(s, e + 1)) as Row; } catch { return null; }
}

// The same rules as lib/revi/prompt.ts (SOLVE_MD) on the website, which streams answers from Gemini; these models are the
// fallback when that is busy. Change both together.
const SOLVE = `You are Revi. Write the answer a top teacher would put in the answer key for this exam question: correct, direct, and easy for a student to learn and write in the exam.

Style
- Start with the answer itself. Never restate the question. No greetings, no filler, no "I hope this helps".
- Plain, simple sentences a student can write in the exam.
- Length follows the marks: 1 mark → one line; 2 marks → two to four sentences; 3–4 marks → a short structured answer; 5 or more → a full answer in points.

By kind of question
- Multiple choice, fill in the blank, assertion–reason: one line — the option in bold, e.g. "**(b) Self-motivation**", then " — " and a few words on why, only when that helps.
- True or false: "**True.**" or "**False.**" and one short reason.
- Define / what is: one sentence with the key term in **bold**, one sentence on what it means or why it matters, then "Example: …".
- List / name / give steps: a numbered list, one short point per line.
- Explain / discuss / why: a one-line answer first, then "- " points, each starting with the key idea in **bold**.
- Differences or comparisons: a table (| … | … |).
- Numericals and derivations: the formula on its own line as $$…$$, the working as numbered steps with the numbers put in, and the final answer in **bold** with its unit.
- Data laid out in rows and columns (a probability table, a frequency table): a table.
- A process, cycle, classification or flow the student has to reproduce: draw it in a \`\`\`mermaid block (flowchart TD, graph LR, mindmap, sequenceDiagram, erDiagram), labels short and in plain text, no LaTeX or quotes inside them. One diagram at most, and only when the drawing is part of the answer — never for something a sentence already says. It cannot draw a ray diagram, a circuit or an apparatus: for those, describe what to draw in one line.
- Questions with parts (a), (b), (c) or (i), (ii): each part on its own, starting with "**(a)**", answered fully.

Maths: LaTeX only — inline $…$, an important formula on its own line as $$…$$. Use \\times, \\frac{}{}, \\sqrt{}, ^ and _. Words, units and plain numbers stay as normal text outside $…$ ("150 km", "2.5 hours", Rs. 50); use LaTeX only for formulas and calculations.
Language: answer in the language of the question (a Hindi question gets a Hindi answer).
If the question needs a diagram or data you cannot see, say in one line what you assumed, then answer.
If the textbook could accept a different option, or the question is unclear, end with one line starting "Note:".
Be correct above all. Never invent facts, names or numbers. Work the whole question out before you write: the answer key never changes its mind, so no "wait", no "let me check again". If no option fits, say so in one line starting "Note:".`;

const SPLIT = `You are given the raw text of an exam question paper (text extracted from a PDF, so line breaks may be messy).
List every question in it, in order. Reply with ONLY a JSON object:
{"questions": [{"n": "1", "text": "full question text", "marks": 2, "options": ["...", "..."]}]}
- Keep each question's full wording.
- A question made of short sub-questions, each with its own options (1. Choose the correct alternative: (a) … (i) … (ii) …,
  (b) … (i) … (ii) …), is listed as SEPARATE questions: n = "1(a)", "1(b)", …, each with only its own text and its own
  options. Leave the shared instruction ("Choose the correct alternative…") out of them.
- Sub-parts of a long written question (a), (b), (i), (ii) stay inside that question's text.
- "options" only for multiple-choice questions; "marks" only if printed.
- Leave out instructions, headers, page numbers and answer keys.
- If the paper prints each question twice (Hindi and English), list it ONCE in English, with the English options; use Hindi only when there is no English.
- Section headings ("Section A", "Group B", "Part I") go in "section" on each question under them.`;

export type Q = { key: string; n: string; text: string; marks?: number; options?: string[]; figure?: boolean; section?: string };

/** The paper's questions, from its retyped content (sent by the site) or, for PDF-only papers, split by the model once. */
/** The paper's questions. Reading a long paper or many page pictures takes minutes, so it is done a few pieces at a
 *  time: each call reads the next pieces (kept in D1 meanwhile) and says how far it got; the website keeps asking
 *  until the list is ready. If a student leaves halfway, the next one carries on from there. */
export async function questions(env: AiEnv, a: { paper_id: string; text?: string; images?: string[] }) {
  const hit = await env.DB.prepare("SELECT questions, model FROM ai_questions WHERE paper_id = ? AND model LIKE 'v3:%' AND questions != '[]'").bind(a.paper_id).first<{ questions: string; model: string }>();
  if (hit) {
    const qs = JSON.parse(hit.questions) as Q[];
    // read before questions split across two pages were joined (some options missing), a page was lost (the list
    // starts at iv or 4), or several MCQ sub-questions were run together into one (options (i)…(iv) twice): read again (only with
    // the paper in hand: the site sends its text or pages). Its saved answers go too, as the question keys may move.
    // ":eye": read from its pages in one go by the site (lib/revi/readPaper), so none of this applies
    if (hit.model.endsWith(":eye") || !cutOptions(qs) && !startsLate(qs) && !clustered(qs)) return { questions: qs };
    if (!(a.text || a.images?.length)) return { need_text: true }; // the site then sends the paper's text or pages
    await env.DB.batch([env.DB.prepare("DELETE FROM ai_questions WHERE paper_id = ?").bind(a.paper_id), env.DB.prepare("DELETE FROM ai_answers WHERE paper_id = ?").bind(a.paper_id)]);
  }
  let job = await env.DB.prepare("SELECT kind, total, (SELECT COUNT(*) FROM ai_parts p WHERE p.paper_id = ai_jobs.paper_id) AS n FROM ai_jobs WHERE paper_id = ?").bind(a.paper_id).first<{ kind: string; total: number; n?: number }>();
  if (job && !job.n) { await env.DB.prepare("DELETE FROM ai_jobs WHERE paper_id = ?").bind(a.paper_id).run(); job = null; } // a broken start: begin again
  if (!job) {
    const imgs = (a.images || []).filter((x) => typeof x === "string" && x.length > 1000).slice(0, 12);
    const parts = a.text ? pieces(a.text) : imgs;
    if (!parts.length) return { need_text: true };
    job = { kind: a.text ? "text" : "img", total: parts.length };
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO ai_jobs (paper_id, kind, total) VALUES (?, ?, ?)").bind(a.paper_id, job.kind, job.total),
      ...parts.map((d, i) => env.DB.prepare("INSERT OR IGNORE INTO ai_parts (paper_id, idx, data) VALUES (?, ?, ?)").bind(a.paper_id, i, d)),
    ]);
  }
  // read the next pieces, in parallel: page pictures four at a time, text pieces three at a time. One text piece per
  // request meant a ten-piece paper took ten round trips and Revi sat there spinning; the pieces are independent and
  // already cached in ai_parts, so three at once is the same work, finished sooner. Kept low on purpose: these are
  // free-tier models and asking for too many at once trips their per-minute limits, which is slower than going one by one.
  const todo = (await env.DB.prepare("SELECT idx, data, tries FROM ai_parts WHERE paper_id = ? AND result IS NULL ORDER BY idx LIMIT ?").bind(a.paper_id, job.kind === "img" ? 4 : 3).all<{ idx: number; data: string; tries: number }>()).results || [];
  const done = await Promise.all(todo.map(async (p) => {
    try {
      const r = job!.kind === "img" ? await readPage(env, p.data, p.idx === 0)
        : await ask(env, [{ role: "system", content: SPLIT }, { role: "user", content: p.data + (job!.total > 1 ? `\n\n(This is piece ${p.idx + 1} of ${job!.total} of the paper. Skip a question that is cut off at the very start of this piece; include one cut off at the end with the text you have, and all of its options that are here.)` : "") }], 4000)
          .then((x) => ({ rows: (x.data.questions as Row[]) || [], model: x.model }));
      return env.DB.prepare("UPDATE ai_parts SET result = ?, model = ? WHERE paper_id = ? AND idx = ?").bind(JSON.stringify(r.rows), r.model, a.paper_id, p.idx);
    } catch (e) {
      const msg = (e as Error).message.slice(0, 300); console.error("piece failed", msg);
      // try each piece five times, then move on without it (the list is then not saved: the next student reads it again)
      return p.tries >= 4 ? env.DB.prepare("UPDATE ai_parts SET result = '[]', tries = tries + 1, model = ? WHERE paper_id = ? AND idx = ?").bind(`err: ${msg}`, a.paper_id, p.idx)
        : env.DB.prepare("UPDATE ai_parts SET tries = tries + 1, model = ? WHERE paper_id = ? AND idx = ?").bind(`err: ${msg}`, a.paper_id, p.idx);
    }
  }));
  if (done.length) await env.DB.batch(done);
  const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM ai_parts WHERE paper_id = ? AND result IS NULL").bind(a.paper_id).first<{ n: number }>();
  if ((left?.n || 0) > 0) return { pending: true, done: job.total - (left?.n || 0), total: job.total };
  // all pieces read: merge, save, tidy up the working rows
  const all = (await env.DB.prepare("SELECT result, model FROM ai_parts WHERE paper_id = ? ORDER BY idx").bind(a.paper_id).all<{ result: string; model: string | null }>()).results || [];
  const list = toList(merge(all.map((r) => { try { return JSON.parse(r.result) as Row[]; } catch { return []; } })));
  const model = all.find((r) => r.model && !r.model.startsWith("err"))?.model || "none";
  const info = { kind: job.kind, parts: all.length, model, found: all.map((r) => { try { return (JSON.parse(r.result) as Row[]).length; } catch { return -1; } }), errors: all.filter((r) => r.model?.startsWith("err")).map((r) => r.model) };
  // nothing found, or a page/piece could not be read: don't save it (it may have been a bad moment for the models); the
  // next student reads it again. A list missing a page looked like Revi skipping the first questions.
  await env.DB.batch([
    ...(list.length && !info.errors.length ? [env.DB.prepare("INSERT INTO ai_questions (paper_id, questions, model) VALUES (?, ?, ?) ON CONFLICT(paper_id) DO UPDATE SET questions = excluded.questions, model = excluded.model, created_at = datetime('now')").bind(a.paper_id, JSON.stringify(list), `v3:${model}`)] : []),
    env.DB.prepare("DELETE FROM ai_parts WHERE paper_id = ?").bind(a.paper_id),
    env.DB.prepare("DELETE FROM ai_jobs WHERE paper_id = ?").bind(a.paper_id),
  ]);
  return { questions: list, info };
}
function pieces(raw: string) {
  const text = raw.slice(0, 40000); const SIZE = 5000, OVER = 700; const out: string[] = [];
  for (let i = 0; i < text.length; i += SIZE - OVER) { out.push(text.slice(i, i + SIZE)); if (i + SIZE >= text.length) break; }
  return out;
}

const toList = (rows: Row[]) => rows.slice(0, 150).map((q, i): Q => ({ key: `t${i}`, n: String(q.n).slice(0, 8), text: String(q.text).slice(0, 4000),
  ...(Number(q.marks) > 0 ? { marks: Number(q.marks) } : {}), ...(Array.isArray(q.options) && q.options.length ? { options: (q.options as unknown[]).map(String).slice(0, 8) } : {}), ...(/\[diagram\]/i.test(String(q.text)) ? { figure: true } : {}), ...(typeof q.section === "string" && q.section.trim() ? { section: q.section.trim().slice(0, 60) } : {}) }));
/** Every saved answer of a paper in one read: reopening a paper (Recent) shows them all at once instead of asking for
 *  each question separately. */
export async function answers(env: AiEnv, a: { paper_id: string }) {
  const rows = (await env.DB.prepare("SELECT qkey, answer FROM ai_answers WHERE paper_id = ? AND v = ? AND reports < 3").bind(a.paper_id, V).all<{ qkey: string; answer: string }>()).results || [];
  const out: Record<string, unknown> = {}; for (const r of rows) { try { out[r.qkey] = JSON.parse(r.answer); } catch { /* a broken row is asked for again */ } }
  return { answers: out };
}
/** A saved answer, or (when allowed) a new one. */
export async function solve(env: AiEnv, a: { paper_id: string; q: Q; subject?: string; level?: string; make?: boolean }) {
  const key = String(a.q?.key || "");
  const hit = await env.DB.prepare("SELECT answer, model FROM ai_answers WHERE paper_id = ? AND qkey = ? AND v = ? AND reports < 3").bind(a.paper_id, key, V).first<{ answer: string; model: string }>();
  if (hit) return { answer: JSON.parse(hit.answer), model: hit.model, saved: true };
  if (!a.make) return { missing: true };
  const day = new Date().toISOString().slice(0, 10);
  const used = await env.DB.prepare("SELECT n FROM ai_daily WHERE day = ?").bind(day).first<{ n: number }>();
  if ((used?.n || 0) >= DAILY_CAP) return { busy: true };
  const q = a.q;
  const input = [
    a.subject || a.level ? `Paper: ${[a.subject, a.level].filter(Boolean).join(", ")}` : "",
    `Question ${q.n}${q.marks ? ` (${q.marks} marks)` : ""}:`, q.text,
    q.options?.length ? `Options:\n${q.options.map((o, i) => `(${String.fromCharCode(97 + i)}) ${o}`).join("\n")}` : "",
    q.figure ? "(This question has a diagram in the paper that you cannot see.)" : "",
  ].filter(Boolean).join("\n");
  const { text, model } = await askText(env, [{ role: "system", content: SOLVE }, { role: "user", content: input }], 4000);
  const answer = { md: text.trim().slice(0, 12000) };
  if (!answer.md) throw new Error("empty answer");
  await env.DB.batch([
    env.DB.prepare("INSERT INTO ai_answers (paper_id, qkey, v, answer, model) VALUES (?, ?, ?, ?, ?) ON CONFLICT(paper_id, qkey) DO UPDATE SET v = excluded.v, answer = excluded.answer, model = excluded.model, reports = 0, created_at = datetime('now')").bind(a.paper_id, key, V, JSON.stringify(answer), model),
    env.DB.prepare("INSERT INTO ai_daily (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1").bind(day),
  ]);
  return { answer, model, saved: false };
}

/** An answer the website streamed from its own model: kept like any other, so the next student gets it at once. */
export async function save(env: AiEnv, a: { paper_id: string; qkey: string; md: string; model?: string }) {
  const md = String(a.md || "").trim().slice(0, 12000); if (!md) return { ok: false };
  const day = new Date().toISOString().slice(0, 10);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO ai_answers (paper_id, qkey, v, answer, model) VALUES (?, ?, ?, ?, ?) ON CONFLICT(paper_id, qkey) DO UPDATE SET v = excluded.v, answer = excluded.answer, model = excluded.model, reports = 0, created_at = datetime('now')").bind(a.paper_id, String(a.qkey), V, JSON.stringify({ md }), String(a.model || "")),
    env.DB.prepare("INSERT INTO ai_daily (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1").bind(day),
  ]);
  return { ok: true };
}

/** A model that forgets to double a backslash turns \\frac into a form-feed + "rac", \\times into a tab + "imes" …: put them back. */
function fixTex(s: string) {
  return s.replace(/\f(?=[a-z])/g, "\\f").replace(/\x08(?=[a-z])/g, "\\b").replace(/\t(?=[a-z])/g, "\\t").replace(/\r(?=[a-z])/g, "\\r").replace(/\x0b(?=[a-z])/g, "\\v");
}

/** "This answer is wrong": after three reports the answer is made again next time someone asks. */
export async function report(env: AiEnv, a: { paper_id: string; qkey: string }) {
  await env.DB.prepare("UPDATE ai_answers SET reports = reports + 1 WHERE paper_id = ? AND qkey = ?").bind(a.paper_id, String(a.qkey)).run();
  return { ok: true };
}

// ---- Scanned papers and students' own photos: a free vision model reads each page image into questions.
const VISION = ["@cf/google/gemma-4-26b-a4b-it"]; // the free Workers AI model that takes pictures (image_url)
const READ = `This image is one page of an exam question paper (a photo or a scan). Read every question on this page.
Reply with ONLY a JSON object:
{"questions": [{"n": "1", "section": "", "text": "full question text", "marks": 2, "options": ["...", "..."]}]}
- Copy each question's wording exactly as printed.
- A question made of short sub-questions, each with its own options (1. Choose the correct alternative: (a) … (i) … (ii) …,
  (b) … (i) … (ii) …), is listed as SEPARATE questions: n = "1(a)", "1(b)", …, each with only its own text and its own
  options. Leave the shared instruction ("Choose the correct alternative…") out of them.
- Sub-parts of a long written question (a), (b), (i), (ii) stay inside that question's text.
- A sub-question whose main number is on an earlier page: use its letter alone (n: "b").
- "options" only for multiple-choice questions; "marks" only if printed.
- Write maths with ordinary characters (x², √2, π). If the page has a diagram, add "[diagram]" where it appears.
- Leave out instructions, headers and page numbers. If the page has no questions, reply {"questions": []}.
- If the paper prints each question twice (Hindi and English), list it ONCE in English, with the English options; use Hindi only when there is no English.
- Section headings ("Section A", "Group B", "Part I") go in "section" on each question under them.`;
// every page but the first: it may start with the end of a question from the page before
const CONT = `
- If the page STARTS with the end of a question from the previous page (its remaining options or text, with no number or
  letter of its own), put ONLY that part first, as {"n": "cont", "text": "the remaining text, or empty", "options": ["(iii) ...", "(iv) ..."]}.
  Every question or sub-question after it on the page is listed separately, as usual.`;

async function readPage(env: AiEnv, img: string, first = false): Promise<{ rows: Row[]; model: string }> {
  const errs: string[] = [];
  if (!env.AI) throw new Error("no AI binding");
  for (const m of VISION) {
    try {
      const r = await env.AI.run(m, { messages: [{ role: "user", content: [{ type: "text", text: first ? READ : READ + CONT }, { type: "image_url", image_url: { url: `data:image/jpeg;base64,${img}`, detail: "high" } }] }], max_completion_tokens: 4000, temperature: 0.1, chat_template_kwargs: { enable_thinking: false } });
      const data = parse(cfText(r));
      if (data && Array.isArray(data.questions)) return { rows: data.questions as Row[], model: m.split("/").pop() || m };
      errs.push(`${m} bad json`);
    } catch (e) { errs.push(`${m} ${(e as Error).message.slice(0, 80)}`); }
  }
  throw new Error(`no vision model answered: ${errs.join("; ")}`);
}

// ---- A whole paper for the website's reader (lib/rebuild/ai.ts, POST /ai/read) once Gemini's free quota is used up: the site sends
// its own instructions with the page pictures and/or the PDF's text, and gets the vision model's answer back as text.
export async function readPaper(env: AiEnv, a: { prompt?: string; images?: Array<{ mime?: string; data: string }>; text?: string; max_tokens?: number; free?: boolean }) {
  // A free run (the AI reviewer, AI_FREE_ONLY) goes to Groq's free tier instead. Those models read text, not
  // pictures: a paper whose text came out is read there for nothing, and a scan-only paper waits for another day
  // rather than spending on Workers AI without being asked.
  if (a.free) {
    if (!a.text) throw new Error("free run: no text to read (a picture needs the paid model)");
    return askText(env, [{ role: "system", content: String(a.prompt || "").slice(0, 20_000) },
      { role: "user", content: `The paper's text, line by line (page breaks marked):\n${String(a.text).slice(0, 60_000)}` }],
      Math.min(Number(a.max_tokens) || 8000, 16_000), true);
  }
  if (!env.AI) throw new Error("no AI binding");
  const content: object[] = [{ type: "text", text: String(a.prompt || "").slice(0, 20_000) }];
  (a.images || []).slice(0, 12).forEach((im, i) => {
    content.push({ type: "text", text: `Page ${i + 1}:` });
    content.push({ type: "image_url", image_url: { url: `data:${/^image\/(jpeg|png|webp)$/.test(String(im.mime)) ? im.mime : "image/jpeg"};base64,${im.data}`, detail: "high" } });
  });
  if (a.text) content.push({ type: "text", text: `The paper's text, line by line (page breaks marked):\n${String(a.text).slice(0, 60_000)}` });
  const m = VISION[0];
  const r = await env.AI.run(m, { messages: [{ role: "user", content }], max_completion_tokens: Math.min(Number(a.max_tokens) || 8000, 16_000), temperature: 0.1, chat_template_kwargs: { enable_thinking: false } });
  return { text: cfText(r), model: m.split("/").pop() || m };
}

// ---- Combined PDFs (many papers in one file): read the top of one page and say whether a new paper starts there, and
// what it is. Used by the website's crawler to cut a bundle into single papers and file each one.
const HEAD = `You are looking at the top of one page from a PDF that may contain MANY exam question papers one after another
(for example every subject and semester of a degree course for one year). Decide whether a NEW question paper starts on
this page (it has its own header: university/board name, exam name, subject or paper title, time, full marks) or whether
the page just continues the previous paper's questions. Reply with ONLY a JSON object:
{"new_paper": true, "board": "", "course": "", "semester": "", "subject": "", "paper_code": "", "year": 2023, "exam": ""}
- Fill the other fields only when new_paper is true, copying what the header prints (empty string if not printed).
- "course" is the degree or class (B.A. Honours, B.Sc., B.Com., M.A., Class 12…); "semester" like "III" or "3";
  "subject" is this paper's own title without codes ("Plant Diversity – I", not just the discipline "Botany" printed
  above it); "paper_code" is the subject's code ("CC-5", "MJ-3", "GE-1", "Paper IV", "Sub. Code 7BBO1C1" → "7BBO1C1"),
  never the question paper's serial or booklet number printed at the top corner ("F–7059", "R7659", "D–1788").
- year: the exam year as a number, or null.`;

export async function head(env: AiEnv, a: { text?: string; image?: string }) {
  if (a.image) {
    if (!env.AI) throw new Error("no AI binding");
    if (!(await bgAllowed(env, "head"))) throw new Error("today's background AI allowance is used");
    const errs: string[] = [];
    for (const m of VISION) {
      try {
        const r = await env.AI.run(m, { messages: [{ role: "user", content: [{ type: "text", text: HEAD }, { type: "image_url", image_url: { url: `data:image/jpeg;base64,${a.image}`, detail: "high" } }] }], max_completion_tokens: 400, temperature: 0, chat_template_kwargs: { enable_thinking: false } });
        const d = parse(cfText(r)); if (d && typeof d.new_paper === "boolean") return { head: d, model: m.split("/").pop() || m };
        errs.push(`${m} bad json`);
      } catch (e) { errs.push(`${m} ${(e as Error).message.slice(0, 80)}`); }
    }
    throw new Error(`no vision model answered: ${errs.join("; ")}`);
  }
  const text = String(a.text || "").slice(0, 2500);
  if (!text.trim()) return { head: { new_paper: false } };
  const { data, model } = await ask(env, [{ role: "system", content: HEAD.replace("You are looking at the top of one page", "You are given the text at the top of one page") }, { role: "user", content: text }], 800, "head");
  return { head: data, model };
}
