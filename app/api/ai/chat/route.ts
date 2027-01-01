import { NextResponse, after } from "next/server";
import { b64, limitOf, userOf } from "@/lib/aiServer";
import { STUDY_CHAT, chatInput, needsWorking } from "@/lib/revi/prompt";
import { streamAnswer, streamEnabled } from "@/lib/revi/stream";

// Revi's chat: a study question typed or spoken without a paper open. Signed-in only, counted with the per-student
// answer limit (lib/aiServer), answered by the same streamed model as paper answers, study topics only (the prompt).
// shortcut: chats aren't saved (no Recent entry), save them once students come back to old chats.
export const dynamic = "force-dynamic";
const ERR = "\n\n[[revi:error]]"; // the panel shows "try again" when an answer ends with this
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  const uid = await userOf(req); if (!uid) return fail("signin", 401);
  // with photos or a PDF added it comes as a form: the same JSON in "data", the files beside it. They are only passed on
  // to the model, never kept.
  const form = (req.headers.get("content-type") || "").includes("multipart/form-data") ? await req.formData().catch(() => null) : null;
  const b = (form ? JSON.parse(String(form.get("data") || "{}")) : await req.json().catch(() => ({}))) as { q?: unknown; history?: unknown; paper?: unknown };
  const files = (form?.getAll("file") || []).filter((f): f is File => typeof f === "object" && /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/.test(f.type)).slice(0, 10);
  if (files.reduce((n, f) => n + f.size, 0) > 13_000_000) return fail("big", 413);
  const images = await Promise.all(files.map(async (f) => ({ mime: f.type, data: b64(new Uint8Array(await f.arrayBuffer())) })));
  const q = typeof b.q === "string" ? b.q.trim() : "";
  if (!q || q.length > 3000) return fail("empty", 400);
  // Four turns at 1,500 characters each put up to 8,000 characters of old conversation in front of every new
  // question — on top of the paper and the system prompt, about 4,300 tokens before the student's actual words,
  // which is most of the wait before the first word comes back. Three shorter turns keep the thread without it.
  const history = (Array.isArray(b.history) ? b.history : []).slice(-3)
    .filter((h): h is { q: string; a: string } => typeof h?.q === "string" && typeof h?.a === "string")
    .map((h) => ({ q: h.q.slice(0, 300), a: h.a.slice(0, 900) }));
  // the paper open in Revi, so "explain question 12" means that paper's question 12
  const paper = typeof b.paper === "string" ? b.paper.slice(0, 4500) : "";
  if (!streamEnabled()) return fail("off", 503);
  const over = await limitOf(req, "answer", uid); if (over) return fail(over, 429);
  const enc = new TextEncoder(); let gone = false;
  const stream = new ReadableStream({
    cancel() { gone = true; },
    start(c) {
      const put = (t: string) => { if (gone) return; try { c.enqueue(enc.encode(t)); } catch { gone = true; } };
      after((async () => {
        const r = await streamAnswer(STUDY_CHAT, chatInput(q, history, paper), put, 60_000, 0.5, { work: needsWorking({ text: q }), images });
        if ("error" in r) { console.error("ai chat", r.error); put(ERR); }
        try { c.close(); } catch { /* already closed */ }
      })());
    },
  });
  return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
