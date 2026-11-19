import { NextResponse } from "next/server";
import { getPaper, getPaperContent } from "@/lib/data";
import { adminClient } from "@/lib/supabaseAdmin";
import { isR2, r2Signed } from "@/lib/r2";
import { fileUrl } from "@/lib/supabase";
import type { PaperContent, Part } from "@/lib/rebuild/types";

// "Solve with AI". The browser only names a paper and a question; the question text always comes from our own copy
// of the paper, so this can't be used as a free general-purpose chatbot. Saved answers are free and unlimited; making
// a new answer counts against a small per-visitor daily limit. The models run on Rewind's Cloudflare service.
export const dynamic = "force-dynamic";
export const maxDuration = 300; // the first read of a long PDF-only paper can take a minute or two

const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
type Q = { key: string; n: string; text: string; marks?: number; options?: string[]; figure?: boolean; section?: string };

let key = ""; // the service key lives in the database; read once per server instance, never sent to browsers
async function serviceKey() {
  if (!key) { const { data } = await adminClient().rpc("d1_sync_key"); key = typeof data === "string" ? data : ""; }
  return key;
}
async function svc<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(`${API}/ai/${path}`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": await serviceKey() }, body: JSON.stringify(body), cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error || `service ${r.status}`);
  return j;
}

const ipOf = (req: Request) => req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
/** true = allowed. New answers: 12 per 10 minutes and 60 per day per network. Fails open if the counter is down. */
async function allowNew(req: Request) {
  const ip = ipOf(req);
  try {
    const sb = adminClient();
    for (const [win, max] of [[600, 12], [86400, 60]] as const) {
      const { data } = await sb.rpc("rate_hit", { p_keys: [`ai:ip:${ip}`], p_window_s: win, p_max: max });
      if (data === false) return false;
    }
  } catch { /* fail open */ }
  return true;
}

// A retyped paper's questions, flattened: sub-parts, options and the "OR" choice go into the question's own text.
const partText = (p: Part) => `(${p.n}) ${p.text}${p.options?.length ? `\n${p.options.map((o, i) => `   (${String.fromCharCode(97 + i)}) ${o}`).join("\n")}` : ""}`;
function fromContent(c: PaperContent): Q[] {
  const out: Q[] = [];
  c.sections.forEach((s, si) => s.questions.forEach((q, qi) => {
    let text = q.text || "";
    if (q.parts?.length) text += `\n${q.parts.map(partText).join("\n")}`;
    if (q.alt) text += `\nOR\n${q.alt.text || ""}${q.alt.parts?.length ? `\n${q.alt.parts.map(partText).join("\n")}` : ""}${q.alt.options?.length ? `\n${q.alt.options.map((o, i) => `(${String.fromCharCode(97 + i)}) ${o}`).join("\n")}` : ""}`;
    if (!text.trim()) return;
    out.push({ key: `s${si}q${qi}`, n: q.n, text: text.trim(), ...(q.marks ? { marks: q.marks } : {}), ...(q.options?.length ? { options: q.options } : {}),
      ...(q.figure || q.figures?.length || q.parts?.some((p) => p.figures?.length) ? { figure: true } : {}), ...(s.title ? { section: s.title } : {}) });
  }));
  return out;
}

async function pdfTextOf(path: string) {
  const url = isR2(path) ? await r2Signed(path, { expires: 300 }) : fileUrl(path);
  const r = await fetch(url, { cache: "no-store" }); if (!r.ok) throw new Error("could not open the PDF");
  const bytes = new Uint8Array(await r.arrayBuffer());
  const mupdf = await import("mupdf"); const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const n = Math.min(doc.countPages(), 30); let text = "";
  for (let i = 0; i < n; i++) { const pg = doc.loadPage(i); text += `${pg.toStructuredText("preserve-whitespace").asText()}\n`; pg.destroy?.(); }
  doc.destroy?.();
  return text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

async function questionsOf(id: string, req: Request | null): Promise<{ questions?: Q[]; scan?: boolean; limited?: boolean; paper?: Awaited<ReturnType<typeof getPaper>> }> {
  const paper = await getPaper(id); if (!paper) return {};
  const content = await getPaperContent(id);
  if (content?.sections?.length) { const qs = fromContent(content); if (qs.length) return { questions: qs, paper }; }
  const first = await svc<{ questions?: Q[]; need_text?: boolean }>("questions", { paper_id: id });
  if (first.questions) return { questions: first.questions, paper };
  if (!req) return { paper };
  if (!paper.file_path) return { scan: true, paper };
  const text = await pdfTextOf(paper.file_path);
  if (text.replace(/\s/g, "").length < 300) return { scan: true, paper }; // a scan with no text layer: photo reading comes later
  if (!(await allowNew(req))) return { limited: true, paper };
  const made = await svc<{ questions?: Q[] }>("questions", { paper_id: id, text });
  return { questions: made.questions || [], paper };
}

const fail = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status, headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("paper") || "";
  try {
    const r = await questionsOf(id, req);
    if (!r.paper) return fail("Paper not found", 404);
    if (r.scan) return NextResponse.json({ scan: true });
    if (r.limited) return fail("You've used today's AI limit. Please try again tomorrow.", 429);
    return NextResponse.json({ questions: (r.questions || []).map(({ key, n, text, marks, options, figure, section }) => ({ key, n, text, marks, options, figure, section })) }, { headers: { "cache-control": "no-store" } });
  } catch (e) { console.error("ai questions", (e as Error).message); return fail("The AI is busy right now. Please try again in a minute.", 503); }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { paper?: string; key?: string; report?: boolean };
  const id = String(b.paper || ""), qkey = String(b.key || "");
  if (!/^[a-z0-9]{1,12}$/.test(qkey)) return fail("Bad question");
  try {
    if (b.report) { await svc("report", { paper_id: id, qkey }); return NextResponse.json({ ok: true }); }
    const r = await questionsOf(id, null);
    const q = r.questions?.find((x) => x.key === qkey); if (!q || !r.paper) return fail("Question not found", 404);
    const ctx = { paper_id: id, q, subject: r.paper.subject, level: [r.paper.body_short || r.paper.body, r.paper.program, r.paper.year].filter(Boolean).join(" ") };
    const saved = await svc<{ answer?: unknown; missing?: boolean }>("solve", ctx);
    if (saved.answer) return NextResponse.json(saved);
    if (!(await allowNew(req))) return fail("You've used today's AI limit. Saved answers still open — try new ones tomorrow.", 429);
    const made = await svc<{ answer?: unknown; busy?: boolean }>("solve", { ...ctx, make: true });
    if (made.busy) return fail("Lots of students are using the AI today. Please try again tomorrow.", 503);
    return NextResponse.json(made);
  } catch (e) { console.error("ai solve", (e as Error).message); return fail("The AI couldn't answer this one right now. Please try again in a minute.", 503); }
}
