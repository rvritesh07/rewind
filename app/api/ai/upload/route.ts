import { NextResponse } from "next/server";
import { LIMITED, b64, limitOf, readUpload, svc, uploadId, userOf, type Read } from "@/lib/aiServer";

import { readByEye } from "@/lib/revi/readPaper";
import { reading } from "@/lib/revi/reading";
import { streamEnabled } from "@/lib/revi/stream";

// A student's own question paper (photos or a PDF) for "Ask AI": read into questions, which the AI panel then answers.
// Nothing is published or kept as a file — only the questions read from it (so the same paper isn't read twice).
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const fail = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  const uid = await userOf(req); if (!uid) return NextResponse.json({ error: "Sign in to use Revi — it's free.", signin: true }, { status: 401 });
  let form: FormData; try { form = await req.formData(); } catch { return fail("Please choose photos or a PDF of the question paper."); }
  const files = form.getAll("file").filter((f): f is File => typeof f === "object" && "arrayBuffer" in f).slice(0, 10);
  if (!files.length) return fail("Please choose photos or a PDF of the question paper.");
  const total = files.reduce((a, f) => a + f.size, 0);
  if (total > 13_000_000) return fail("These files are too big. Try fewer pages, or photos instead of a large PDF.");
  const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  if (files.some(isPdf) && files.length > 1) return fail("Please upload one PDF, or up to 10 photos.");
  if (!files.every((f) => isPdf(f) || /^image\//.test(f.type))) return fail("Only photos (JPG, PNG) or a PDF, please.");
  try {
    const bytes = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
    const id = uploadId(bytes);
    const r = await svc<Read>("questions", { paper_id: id });
    const body = (r: Read) => r.questions ? { id, questions: r.questions.map(({ key, n, text, marks, options, figure, section }) => ({ key, n, text, marks, options, figure, section })) } : { id, pending: true, done: r.done || 0, total: r.total || 0 };
    if (r.need_text) {
      const over = await limitOf(req, "read", uid); if (over) return fail(LIMITED[over], 429);
      return reading(async (found) => {
        const qs = streamEnabled() ? await readByEye(id, bytes.map((b, i) => ({ mime: isPdf(files[i]) ? "application/pdf" : files[i].type, data: b64(b) })), found) : null;
        if (!qs && total > 4_200_000) throw new Error("too big for the other reader"); // the container's limit
        return qs ? { questions: qs } : readUpload(id, bytes, isPdf(files[0]));
      }, async (x) => body(x));
    }
    return NextResponse.json(body(r), { headers: { "cache-control": "no-store" } });
  } catch (e) { console.error("ai upload", (e as Error).message); return fail("Revi couldn't read this right now. Please try again in a minute.", 503); }
}
