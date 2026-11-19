import { NextResponse } from "next/server";
import { allowNew, hasText, pdfImages, pdfText, photoImage, svc, uploadId, type Q } from "@/lib/aiServer";

// A student's own question paper (photos or a PDF) for "Ask AI": read into questions, which the AI panel then answers.
// Nothing is published or kept as a file — only the questions read from it (so the same paper isn't read twice).
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const fail = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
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
    const seen = await svc<{ questions?: Q[] }>("questions", { paper_id: id });
    let qs = seen.questions;
    if (!qs) {
      if (!(await allowNew(req, "read"))) return fail("You've read a lot of papers today. Please try again tomorrow.", 429);
      if (isPdf(files[0])) {
        const text = await pdfText(bytes[0]);
        qs = hasText(text) ? (await svc<{ questions?: Q[] }>("questions", { paper_id: id, text })).questions
          : (await svc<{ questions?: Q[] }>("read", { paper_id: id, images: await pdfImages(bytes[0]) })).questions;
      } else {
        qs = (await svc<{ questions?: Q[] }>("read", { paper_id: id, images: await Promise.all(bytes.map(photoImage)) })).questions;
      }
    }
    return NextResponse.json({ id, questions: (qs || []).map(({ key, n, text, marks, options, figure }) => ({ key, n, text, marks, options, figure })) }, { headers: { "cache-control": "no-store" } });
  } catch (e) { console.error("ai upload", (e as Error).message); return fail("The AI couldn't read this right now. Please try again in a minute.", 503); }
}
