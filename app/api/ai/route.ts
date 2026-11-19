import { NextResponse } from "next/server";
import { getPaper, getPaperContent } from "@/lib/data";
import { allowNew, hasText, pdfImages, pdfText, storedPdf, svc, type Q } from "@/lib/aiServer";
import type { PaperContent, Part } from "@/lib/rebuild/types";

// "Solve with AI". The browser only names a paper and a question; the question text always comes from our own copy
// of the paper, so this can't be used as a free general-purpose chatbot. Saved answers are free and unlimited; making
// a new answer counts against a small per-visitor daily limit. The models run on Rewind's Cloudflare service.
export const dynamic = "force-dynamic";
export const maxDuration = 300; // the first read of a long PDF-only paper can take a minute or two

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

async function questionsOf(id: string, req: Request | null): Promise<{ questions?: Q[]; scan?: boolean; limited?: boolean; paper?: Awaited<ReturnType<typeof getPaper>> }> {
  const paper = await getPaper(id); if (!paper) return {};
  const content = await getPaperContent(id);
  if (content?.sections?.length) { const qs = fromContent(content); if (qs.length) return { questions: qs, paper }; }
  const first = await svc<{ questions?: Q[]; need_text?: boolean }>("questions", { paper_id: id });
  if (first.questions) return { questions: first.questions, paper };
  if (!req) return { paper };
  if (!paper.file_path) return { scan: true, paper };
  const bytes = await storedPdf(paper.file_path); const text = await pdfText(bytes);
  if (!(await allowNew(req, "read"))) return { limited: true, paper };
  if (hasText(text)) { const made = await svc<{ questions?: Q[] }>("questions", { paper_id: id, text }); return { questions: made.questions || [], paper }; }
  // a scan with no text layer: a vision model reads the page pictures
  const read = await svc<{ questions?: Q[] }>("read", { paper_id: id, images: await pdfImages(bytes) });
  return { questions: read.questions || [], paper };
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
  const b = (await req.json().catch(() => ({}))) as { paper?: string; upload?: string; key?: string; report?: boolean };
  const id = String(b.paper || b.upload || ""), qkey = String(b.key || "");
  if (!/^[a-z0-9]{1,12}$/.test(qkey)) return fail("Bad question");
  try {
    if (b.report) { await svc("report", { paper_id: id, qkey }); return NextResponse.json({ ok: true }); }
    // a student's own upload: its questions were read and saved by /api/ai/upload
    const r = b.upload ? { questions: (await svc<{ questions?: Q[] }>("questions", { paper_id: id })).questions, paper: null } : await questionsOf(id, null);
    const q = r.questions?.find((x) => x.key === qkey); if (!q || (!b.upload && !r.paper)) return fail("Question not found", 404);
    const ctx = { paper_id: id, q, subject: r.paper?.subject, level: r.paper ? [r.paper.body_short || r.paper.body, r.paper.program, r.paper.year].filter(Boolean).join(" ") : undefined };
    const saved = await svc<{ answer?: unknown; missing?: boolean }>("solve", ctx);
    if (saved.answer) return NextResponse.json(saved);
    if (!(await allowNew(req))) return fail("You've used today's AI limit. Saved answers still open — try new ones tomorrow.", 429);
    const made = await svc<{ answer?: unknown; busy?: boolean }>("solve", { ...ctx, make: true });
    if (made.busy) return fail("Lots of students are using the AI today. Please try again tomorrow.", 503);
    return NextResponse.json(made);
  } catch (e) { console.error("ai solve", (e as Error).message); return fail("The AI couldn't answer this one right now. Please try again in a minute.", 503); }
}
