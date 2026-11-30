import { NextResponse } from "next/server";
import { allowNew, photoImage, startPdf, svc, uploadId, userOf, type Read } from "@/lib/aiServer";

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
  if (total > 4_200_000) return fail("These files are too big. Try fewer pages, or photos instead of a large PDF.");
  const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  if (files.some(isPdf) && files.length > 1) return fail("Please upload one PDF, or up to 10 photos.");
  if (!files.every((f) => isPdf(f) || /^image\//.test(f.type))) return fail("Only photos (JPG, PNG) or a PDF, please.");
  try {
    const bytes = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
    const id = uploadId(bytes);
    let r = await svc<Read>("questions", { paper_id: id });
    if (r.need_text) {
      if (!(await allowNew(req, "read", uid))) return fail("You've asked Revi to read a lot of papers today. Please try again a little later.", 429);
      r = isPdf(files[0]) ? await startPdf(id, bytes[0]) : await svc<Read>("questions", { paper_id: id, images: await Promise.all(bytes.map(photoImage)) });
    }
    const body = r.questions ? { id, questions: r.questions.map(({ key, n, text, marks, options, figure, section }) => ({ key, n, text, marks, options, figure, section })) } : { id, pending: true, done: r.done || 0, total: r.total || 0 };
    return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
  } catch (e) { console.error("ai upload", (e as Error).message); return fail("Revi couldn't read this right now. Please try again in a minute.", 503); }
}
