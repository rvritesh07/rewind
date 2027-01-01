import { NextResponse } from "next/server";
import { getPaper, getPaperContent } from "@/lib/data";
import { LIMITED, b64, limitOf, readStored, storedPdf, svc, userOf, type Q, type Read } from "@/lib/aiServer";
import type { PaperContent, Part } from "@/lib/rebuild/types";
import { after } from "next/server";
import { SOLVE_MD, needsWorking, secondThoughts, solveInput } from "@/lib/revi/prompt";
import { FIG_PREFIX, r2Get } from "@/lib/r2";
import { readByEye } from "@/lib/revi/readPaper";
import { streamAnswer, streamEnabled } from "@/lib/revi/stream";
import { hasPass, usePass } from "@/lib/passes";
import { isPlus } from "@/lib/plus";
import { REWARDS } from "@/lib/passRule";
import { reading } from "@/lib/revi/reading";

// "Solve with AI". The browser only names a paper and a question; the question text always comes from our own copy
// of the paper, so this can't be used as a free general-purpose chatbot. Saved answers are free and unlimited; making
// a new answer counts against a small per-visitor daily limit. The models run on Rewind's Cloudflare service.
export const dynamic = "force-dynamic";
export const maxDuration = 300; // the first read of a long PDF-only paper can take a minute or two

// A retyped paper's questions, flattened: sub-parts, options and the "OR" choice go into the question's own text.
const partText = (p: Part) => `(${p.n}) ${p.text}${p.options?.length ? `\n${p.options.map((o, i) => `   (${String.fromCharCode(97 + i)}) ${o}`).join("\n")}` : ""}`;
function fromContent(c: PaperContent): (Q & { figs?: string[] })[] {
  const out: (Q & { figs?: string[] })[] = [];
  c.sections.forEach((s, si) => s.questions.forEach((q, qi) => {
    let text = q.text || "";
    if (q.parts?.length) text += `\n${q.parts.map(partText).join("\n")}`;
    if (q.alt) text += `\nOR\n${q.alt.text || ""}${q.alt.parts?.length ? `\n${q.alt.parts.map(partText).join("\n")}` : ""}${q.alt.options?.length ? `\n${q.alt.options.map((o, i) => `(${String.fromCharCode(97 + i)}) ${o}`).join("\n")}` : ""}`;
    if (!text.trim()) return;
    const figs = [...(q.figures || []), ...(q.parts || []).flatMap((p) => p.figures || []), ...(q.alt?.figures || [])].flatMap((f) => f.src || []);
    out.push({ key: `s${si}q${qi}`, n: q.n, text: text.trim(), ...(q.marks ? { marks: q.marks } : {}), ...(q.options?.length ? { options: q.options } : {}),
      ...(q.figure || q.figures?.length || q.parts?.some((p) => p.figures?.length) ? { figure: true } : {}), ...(s.title ? { section: s.title } : {}), ...(figs.length ? { figs } : {}) });
  }));
  return out;
}

/** A question's diagrams (kept on R2, shown at /fig/…), for the model to look at. One that can't be had is left out. */
async function diagrams(figs: string[] = []) {
  const got = await Promise.all(figs.filter((f) => /^\/fig\/[\w/.-]+\.(webp|png|jpe?g)$/i.test(f) && !f.includes("..")).slice(0, 4).map(async (f) => {
    try {
      const r = await r2Get(FIG_PREFIX + f.slice(5)); if (!r.ok) return null;
      const b = new Uint8Array(await r.arrayBuffer()); if (b.length > 1_500_000) return null;
      const ext = f.split(".").pop()!.toLowerCase(); return { mime: `image/${ext === "jpg" ? "jpeg" : ext}`, data: b64(b) };
    } catch { return null; }
  }));
  return got.filter((x): x is { mime: string; data: string } => !!x);
}

type Got = Read & { scan?: boolean; limited?: "soon" | "day"; read?: string; paper?: Awaited<ReturnType<typeof getPaper>> };
async function questionsOf(id: string, req: Request | null, uid = ""): Promise<Got> {
  const paper = await getPaper(id); if (!paper) return {};
  const content = await getPaperContent(id);
  if (content?.sections?.length) { const qs = fromContent(content); if (qs.length) return { questions: qs, paper }; }
  const r = await svc<Read>("questions", { paper_id: id }); // gives the list, or reads the next pieces of a paper being read
  if (!r.need_text || !req) return { ...r, paper };
  if (!paper.file_path) return { scan: true, paper };
  const over = await limitOf(req, "read", uid); if (over) return { limited: over, paper };
  return { read: paper.file_path, paper };
}

// the panel shows "try again" when a streamed answer ends with this
const ERR = "\n\n[[revi:error]]";
async function made(ctx: object) {
  const m = await svc<{ answer?: unknown; busy?: boolean }>("solve", { ...ctx, make: true });
  if (m.busy) return fail("Lots of students are using Revi today. Please try again tomorrow.", 503);
  return NextResponse.json(m);
}
const fail = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status, headers: { "cache-control": "no-store" } });

const out = (r: Read) => r.questions ? { questions: r.questions.map(({ key, n, text, marks, options, figure, section }) => ({ key, n, text, marks, options, figure, section })) }
  : { pending: true, done: r.done || 0, total: r.total || 0 };

// the questions come with every answer already saved for them (one read), so a paper opened again shows at once;
// if that read fails, each answer is still asked for on its own as before
async function withAnswers(id: string, o: ReturnType<typeof out>) {
  if (!("questions" in o) || !o.questions?.length) return o;
  const a = await svc<{ answers?: Record<string, unknown> }>("answers", { paper_id: id }).catch(() => ({ answers: undefined }));
  return a.answers ? { ...o, answers: a.answers } : o;
}
async function readPaper(id: string, path: string, found: (n: number) => void): Promise<Read> {
  const qs = streamEnabled() ? await readByEye(id, [{ mime: "application/pdf", data: b64(await storedPdf(path)) }], found) : null;
  return qs ? { questions: qs } : readStored(id, path);
}
// GET ?paper=… (a paper on Rewind) or ?upload=… (a student's own, see /api/ai/upload). While a paper is being read this
// answers {pending, done, total}; the panel asks again until the questions are ready.
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams; const id = sp.get("paper") || ""; const up = sp.get("upload") || "";
  const uid = await userOf(req); if (!uid) return NextResponse.json({ error: "Sign in to use Revi — it's free.", signin: true }, { status: 401 });
  try {
    if (up) { const r = await svc<Read>("questions", { paper_id: up }); return r.need_text ? fail("Please upload the paper again.", 410) : NextResponse.json(await withAnswers(up, out(r)), { headers: { "cache-control": "no-store" } }); }
    // FREE.revi new papers a day are free (REWARDS on). ?peek=1 (warming a Recent item) never uses up a free one.
    const pass = REWARDS && !(await isPlus(uid)) ? await usePass(`u:${uid}`, "revi", id, sp.get("peek") !== "1") : null;
    if (pass && !pass.ok) return NextResponse.json({ locked: pass }, { headers: { "cache-control": "no-store" } });
    const r = await questionsOf(id, req, uid);
    if (!r.paper) return fail("Paper not found", 404);
    if (r.scan) return NextResponse.json({ scan: true });
    if (r.limited) return fail(LIMITED[r.limited], 429);
    if (r.read) return reading((found) => readPaper(id, r.read!, found), async (x) => ({ ...(await withAnswers(id, out(x))), ...(pass ? { pass } : {}) }));
    return NextResponse.json({ ...(await withAnswers(id, out(r))), ...(pass ? { pass } : {}) }, { headers: { "cache-control": "no-store" } });
  } catch (e) { console.error("ai questions", (e as Error).message); return fail("Revi is busy right now. Please try again in a minute.", 503); }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { paper?: string; upload?: string; key?: string; report?: boolean };
  const id = String(b.paper || b.upload || ""), qkey = String(b.key || "");
  if (!/^[a-z0-9]{1,12}$/.test(qkey)) return fail("Bad question");
  const uid = await userOf(req); if (!uid) return NextResponse.json({ error: "Sign in to use Revi — it's free.", signin: true }, { status: 401 });
  try {
    if (b.report) { await svc("report", { paper_id: id, qkey }); return NextResponse.json({ ok: true }); }
    if (REWARDS && b.paper && !(await hasPass(`u:${uid}`, "revi", id)) && !(await isPlus(uid))) return NextResponse.json({ error: "locked", locked: true }, { status: 402 });
    // a student's own upload: its questions were read and saved by /api/ai/upload
    const r = b.upload ? { questions: (await svc<{ questions?: Q[] }>("questions", { paper_id: id })).questions, paper: null } : await questionsOf(id, null);
    const r0 = r; const q: (Q & { figs?: string[] }) | undefined = r.questions?.find((x) => x.key === qkey); if (!q || (!b.upload && !r.paper)) return fail("Question not found", 404);
    const ctx = { paper_id: id, q, subject: r.paper?.subject, level: r.paper ? [r.paper.body_short || r.paper.body, r.paper.program, r.paper.year].filter(Boolean).join(" ") : undefined };
    const saved = await svc<{ answer?: unknown; missing?: boolean }>("solve", ctx);
    if (saved.answer) return NextResponse.json(saved);
    const over = await limitOf(req, "answer", uid); if (over) return fail(LIMITED[over], 429);
    if (!streamEnabled()) return made(ctx);
    // A new answer is streamed: plain text, piece by piece, as the AI writes it (the panel shows it live), then saved
    // so the next student gets it instantly. If the AI fails before writing anything, the Cloudflare models answer.
    const enc = new TextEncoder(); let gone = false;
    const stream = new ReadableStream({
      cancel() { gone = true; }, // the student closed Revi: the answer is still finished and saved
      start(c) {
        const put = (t: string) => { if (gone) return; try { c.enqueue(enc.encode(t)); } catch { gone = true; } };
        after((async () => {
          let md = "";
          let images: { mime: string; data: string }[] = await diagrams(q.figs);
          // a diagram we have no cutting of: the model looks at the paper itself
          if (q.figure && !images.length && r0.paper?.file_path && (r0.paper.file_size || 9e9) < 8_000_000) images = await storedPdf(r0.paper.file_path).then((b) => [{ mime: "application/pdf", data: b64(b) }]).catch(() => []);
          const r = await streamAnswer(SOLVE_MD, solveInput(q, { subject: ctx.subject, level: ctx.level }, images.length > 0), (t) => { md += t; put(t); }, 90_000, 0.3, { work: needsWorking(q), images });
          if ("model" in r && secondThoughts(md)) console.error("ai solve: second thoughts, not saved", id, qkey);
          else if ("model" in r) await svc("save", { paper_id: id, qkey, md, model: r.model }).catch((e) => console.error("ai save", (e as Error).message));
          else if (!r.partial) {
            try { const m = await svc<{ answer?: { md?: string }; busy?: boolean }>("solve", { ...ctx, make: true }); put(m.answer?.md || ERR); }
            catch { put(ERR); }
          } else put(ERR);
          try { c.close(); } catch { /* already closed */ }
        })());
      },
    });
    return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
  } catch (e) { console.error("ai solve", (e as Error).message); return fail("Revi couldn't answer this one right now. Please try again in a minute.", 503); }
}
