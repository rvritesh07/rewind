// "Solve with AI": step-by-step answers to the questions of a paper, made by free open models and saved in D1, so each
// question is answered once and every later student gets the saved answer instantly.
// Models, in order: gpt-oss-120b on Groq (free, fast) → the same model on Cloudflare Workers AI (free daily allowance)
// → the smaller gpt-oss-20b on each. Only the website talks to these endpoints (x-sync-key); students never call them.
type Row = Record<string, unknown>;
export interface AiEnv { DB: D1Database; AI?: { run(model: string, input: unknown): Promise<unknown> }; GROQ_API_KEY?: string }

const V = 1; // bump when the prompt changes enough that saved answers should be made again
const DAILY_CAP = 4000; // new answers per day for the whole site — a safety net for the free allowances

let ready = false;
async function ensure(db: D1Database) {
  if (ready) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS ai_questions (paper_id TEXT PRIMARY KEY, questions TEXT NOT NULL, model TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))"),
    db.prepare("CREATE TABLE IF NOT EXISTS ai_answers (paper_id TEXT NOT NULL, qkey TEXT NOT NULL, v INTEGER NOT NULL, answer TEXT NOT NULL, model TEXT, reports INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (paper_id, qkey))"),
    db.prepare("CREATE TABLE IF NOT EXISTS ai_daily (day TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0)"),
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

/** Ask the models in order until one gives usable JSON. */
async function ask(env: AiEnv, msgs: Msg[], maxTokens: number): Promise<{ data: Row; model: string }> {
  const errs: string[] = [];
  for (const m of MODELS) {
    try {
      let text = "";
      if (m.via === "groq") {
        if (!env.GROQ_API_KEY) continue;
        const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST", headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, "content-type": "application/json" },
          body: JSON.stringify({ model: m.id, messages: msgs, temperature: 0.2, max_completion_tokens: maxTokens, reasoning_effort: "medium", response_format: { type: "json_object" } }),
        });
        if (!r.ok) { errs.push(`${m.via}/${m.name} ${r.status}`); continue; }
        const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
        text = j.choices?.[0]?.message?.content || "";
      } else {
        if (!env.AI) continue;
        text = cfText(await env.AI.run(m.id, { instructions: msgs[0].content, input: msgs[1].content, reasoning: { effort: "medium" } }));
      }
      const data = parse(text);
      if (data) return { data, model: `${m.name}@${m.via}` };
      errs.push(`${m.via}/${m.name} bad json`);
    } catch (e) { errs.push(`${m.via}/${m.name} ${(e as Error).message.slice(0, 80)}`); }
  }
  throw new Error(`no model answered: ${errs.join("; ")}`);
}
function parse(t: string): Row | null {
  if (!t) return null; const s = t.indexOf("{"), e = t.lastIndexOf("}");
  if (s < 0 || e <= s) return null;
  try { return JSON.parse(t.slice(s, e + 1)) as Row; } catch { return null; }
}

const SOLVE = `You are a patient, accurate teacher helping an Indian student revise from a previous year exam paper.
Answer the question you are given. Reply with ONLY a JSON object:
{"answer": "...", "steps": ["...", "..."], "tip": "..."}
- "answer": the final answer, complete enough to write in the exam. For a multiple-choice question start with the option, e.g. "(b) 4.5 N". For theory questions write the answer the way a good student would, at the length the marks deserve (about 30 words per mark).
- "steps": the working or the key points, in order, one short step per item. Empty list if not needed.
- "tip": one short line — a formula to remember or a common mistake. Empty string if nothing useful.
- Plain text only. No LaTeX, no Markdown, no HTML. Write maths with ordinary characters: x², √2, π, ≤, ×, ÷, a/b, sin θ.
- Answer in the same language as the question (Hindi questions in Hindi).
- If the question depends on a diagram or data you cannot see, solve what you can and say plainly what you assumed.
- Be correct above all. If you are unsure, say so in the tip instead of guessing confidently.`;

const SPLIT = `You are given the raw text of an exam question paper (text extracted from a PDF, so line breaks may be messy).
List every question in it, in order. Reply with ONLY a JSON object:
{"questions": [{"n": "1", "text": "full question text", "marks": 2, "options": ["...", "..."]}]}
- Keep each question's full wording. Put sub-questions (a), (b), (i), (ii) inside the same question's text.
- "options" only for multiple-choice questions; "marks" only if printed.
- Leave out instructions, headers, page numbers and answer keys.`;

export type Q = { key: string; n: string; text: string; marks?: number; options?: string[]; figure?: boolean; section?: string };

/** The paper's questions, from its retyped content (sent by the site) or, for PDF-only papers, split by the model once. */
export async function questions(env: AiEnv, a: { paper_id: string; text?: string }) {
  await ensure(env.DB);
  const hit = await env.DB.prepare("SELECT questions FROM ai_questions WHERE paper_id = ? AND model LIKE 'v2:%'").bind(a.paper_id).first<{ questions: string }>(); // v2 = read in pieces
  if (hit) return { questions: JSON.parse(hit.questions) as Q[] };
  if (!a.text) return { need_text: true };
  // long papers are read in overlapping pieces, so no question is cut off; repeats (same number) keep the fuller text
  const text = a.text.slice(0, 40000); const SIZE = 7000, OVER = 900; const parts: string[] = [];
  for (let i = 0; i < text.length; i += SIZE - OVER) { parts.push(text.slice(i, i + SIZE)); if (i + SIZE >= text.length) break; }
  const byN = new Map<string, Row>(); let model = "";
  for (const [k, part] of parts.entries()) {
    const hint = parts.length > 1 ? `\n\n(This is piece ${k + 1} of ${parts.length} of the paper. Skip a question that is cut off at the very start of this piece; include one cut off at the end with the text you have.)` : "";
    const r = await ask(env, [{ role: "system", content: SPLIT }, { role: "user", content: part + hint }], 6000); model = r.model;
    for (const q of (r.data.questions as Row[]) || []) {
      if (typeof q?.text !== "string" || q.text.trim().length <= 3) continue;
      const n = String(q.n ?? "").trim() || `#${byN.size + 1}`; const cur = byN.get(n);
      if (!cur || String(cur.text).length < q.text.length) byN.set(n, cur ? { ...q, n } : { ...q, n });
    }
  }
  const list = [...byN.values()].slice(0, 150)
    .map((q, i): Q => ({ key: `t${i}`, n: String(q.n).slice(0, 8), text: String(q.text).slice(0, 4000), ...(Number(q.marks) > 0 ? { marks: Number(q.marks) } : {}), ...(Array.isArray(q.options) && q.options.length ? { options: (q.options as unknown[]).map(String).slice(0, 8) } : {}) }));
  if (!list.length) return { questions: [] };
  await env.DB.prepare("INSERT INTO ai_questions (paper_id, questions, model) VALUES (?, ?, ?) ON CONFLICT(paper_id) DO UPDATE SET questions = excluded.questions, model = excluded.model").bind(a.paper_id, JSON.stringify(list), `v2:${model}`).run();
  return { questions: list };
}

/** A saved answer, or (when allowed) a new one. */
export async function solve(env: AiEnv, a: { paper_id: string; q: Q; subject?: string; level?: string; make?: boolean }) {
  await ensure(env.DB);
  const key = String(a.q?.key || "");
  const hit = await env.DB.prepare("SELECT answer, model FROM ai_answers WHERE paper_id = ? AND qkey = ? AND v = ? AND reports < 3").bind(a.paper_id, key, V).first<{ answer: string; model: string }>();
  if (hit) return { answer: JSON.parse(hit.answer), model: hit.model, saved: true };
  if (!a.make) return { missing: true };
  const day = new Date().toISOString().slice(0, 10);
  const used = await env.DB.prepare("SELECT n FROM ai_daily WHERE day = ?").bind(day).first<{ n: number }>();
  if ((used?.n || 0) >= DAILY_CAP) return { busy: true };
  const q = a.q;
  const body = [
    a.subject || a.level ? `Paper: ${[a.subject, a.level].filter(Boolean).join(", ")}` : "",
    `Question ${q.n}${q.marks ? ` (${q.marks} marks)` : ""}:`, q.text,
    q.options?.length ? `Options:\n${q.options.map((o, i) => `(${String.fromCharCode(97 + i)}) ${o}`).join("\n")}` : "",
    q.figure ? "(This question has a diagram in the paper that you cannot see.)" : "",
  ].filter(Boolean).join("\n");
  const { data, model } = await ask(env, [{ role: "system", content: SOLVE }, { role: "user", content: body }], 3000);
  const answer = {
    answer: String(data.answer || "").slice(0, 6000),
    steps: Array.isArray(data.steps) ? (data.steps as unknown[]).map(String).filter(Boolean).slice(0, 20) : [],
    tip: typeof data.tip === "string" ? data.tip.slice(0, 400) : "",
  };
  if (!answer.answer) throw new Error("empty answer");
  await env.DB.batch([
    env.DB.prepare("INSERT INTO ai_answers (paper_id, qkey, v, answer, model) VALUES (?, ?, ?, ?, ?) ON CONFLICT(paper_id, qkey) DO UPDATE SET v = excluded.v, answer = excluded.answer, model = excluded.model, reports = 0, created_at = datetime('now')").bind(a.paper_id, key, V, JSON.stringify(answer), model),
    env.DB.prepare("INSERT INTO ai_daily (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1").bind(day),
  ]);
  return { answer, model, saved: false };
}

/** "This answer is wrong": after three reports the answer is made again next time someone asks. */
export async function report(env: AiEnv, a: { paper_id: string; qkey: string }) {
  await ensure(env.DB);
  await env.DB.prepare("UPDATE ai_answers SET reports = reports + 1 WHERE paper_id = ? AND qkey = ?").bind(a.paper_id, String(a.qkey)).run();
  return { ok: true };
}

// ---- Scanned papers and students' own photos: a free vision model reads each page image into questions.
const VISION = ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/google/gemma-4-26b-a4b-it"];
const READ = `This image is one page of an exam question paper (a photo or a scan). Read every question on this page.
Reply with ONLY a JSON object:
{"questions": [{"n": "1", "text": "full question text", "marks": 2, "options": ["...", "..."]}]}
- Copy each question's wording exactly as printed, with its sub-parts (a), (b), (i), (ii) inside the same text.
- "options" only for multiple-choice questions; "marks" only if printed.
- Write maths with ordinary characters (x², √2, π). If the page has a diagram, add "[diagram]" where it appears.
- Leave out instructions, headers and page numbers. If the page has no questions, reply {"questions": []}.`;

async function readPage(env: AiEnv, img: string): Promise<{ rows: Row[]; model: string }> {
  const errs: string[] = [];
  if (!env.AI) throw new Error("no AI binding");
  for (const m of VISION) {
    try {
      const r = await env.AI.run(m, { messages: [{ role: "user", content: [{ type: "text", text: READ }, { type: "image_url", image_url: { url: `data:image/jpeg;base64,${img}` } }] }], max_tokens: 4000, temperature: 0.1 });
      const data = parse(cfText(r));
      if (data && Array.isArray(data.questions)) return { rows: data.questions as Row[], model: m.split("/").pop() || m };
      errs.push(`${m} bad json`);
    } catch (e) { errs.push(`${m} ${(e as Error).message.slice(0, 80)}`); }
  }
  throw new Error(`no vision model answered: ${errs.join("; ")}`);
}

/** Page images (base64 JPEG) → the paper's questions, saved like any other paper's. */
export async function read(env: AiEnv, a: { paper_id: string; images?: string[] }) {
  await ensure(env.DB);
  const hit = await env.DB.prepare("SELECT questions FROM ai_questions WHERE paper_id = ? AND model LIKE 'v2:%'").bind(a.paper_id).first<{ questions: string }>();
  if (hit) return { questions: JSON.parse(hit.questions) as Q[] };
  const imgs = (a.images || []).filter((x) => typeof x === "string" && x.length > 1000).slice(0, 12);
  if (!imgs.length) return { questions: [] };
  // three pages at a time; pages keep their order
  const pages: { rows: Row[]; model: string }[] = new Array(imgs.length);
  for (let i = 0; i < imgs.length; i += 3) {
    const got = await Promise.all(imgs.slice(i, i + 3).map((img) => readPage(env, img).catch(() => ({ rows: [] as Row[], model: "" }))));
    got.forEach((g, k) => { pages[i + k] = g; });
  }
  const byN = new Map<string, Row>(); let model = "";
  for (const p of pages) {
    if (p.model) model = p.model;
    for (const q of p.rows) {
      if (typeof q?.text !== "string" || q.text.trim().length <= 3) continue;
      const n = String(q.n ?? "").trim() || `#${byN.size + 1}`; const cur = byN.get(n);
      // the same number on a later page is usually the rest of a question that ran over
      byN.set(n, cur ? (String(cur.text).length >= q.text.length ? cur : { ...q, n }) : { ...q, n });
    }
  }
  const list = [...byN.values()].slice(0, 150).map((q, i): Q => ({ key: `t${i}`, n: String(q.n).slice(0, 8), text: String(q.text).slice(0, 4000),
    ...(Number(q.marks) > 0 ? { marks: Number(q.marks) } : {}), ...(Array.isArray(q.options) && q.options.length ? { options: (q.options as unknown[]).map(String).slice(0, 8) } : {}), ...(/\[diagram\]/i.test(String(q.text)) ? { figure: true } : {}) }));
  if (list.length) await env.DB.prepare("INSERT INTO ai_questions (paper_id, questions, model) VALUES (?, ?, ?) ON CONFLICT(paper_id) DO UPDATE SET questions = excluded.questions, model = excluded.model").bind(a.paper_id, JSON.stringify(list), `v2:${model}`).run();
  return { questions: list };
}
