import { NextResponse } from "next/server";
import { d1All } from "@/lib/d1";
import { who } from "@/lib/whoServer";
import { coreClient } from "@/lib/coreDb";
import type { Rule } from "@/lib/crawler/types";
import { fixMissingFigures, previewRules, recheckReview, runCrawl, testSource } from "@/lib/crawler/run";
import type { Source } from "@/lib/crawler/types";
import { relayFile, relayPages, relayPending, relayPreview } from "@/lib/crawler/relay";
import { pdfFigure, pdfInfo, pdfPage, pdfSheet, pdfSplit, pdfText, storedThumb } from "@/lib/crawler/pdfsplit";
import { aglasemDoc, aglasemList, contentToPaper, imageSheet, imagesStage, imagesToPaper, selfstudysFetch, storedToPaper } from "@/lib/crawler/imagedoc";
import { unstable_cache } from "next/cache";

// Every source's counts in one query. It walks the whole crawl list, so it is kept for two minutes: the Sources tab is
// opened again and again while the team works, and the numbers only have to be roughly current.
const sourceCounts = unstable_cache(async () => {
  const rows = await d1All<{ s: string; st: string; n: number }>("SELECT source_id s, status st, COUNT(*) n FROM crawl_items WHERE source_id IS NOT NULL GROUP BY source_id, status");
  const c: Record<string, Record<string, number>> = {}; for (const r of rows) (c[r.s] ||= {})[r.st] = r.n;
  return c;
}, ["crawl-source-counts-v1"], { revalidate: 120 });

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// "Run now" from the admin panel. The caller must be a signed-in admin.
// Uses the service key when it is set; otherwise it runs with the admin's own session (admins can write everything the crawler needs).
export async function POST(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return new NextResponse("Unauthorized", { status: 401 });
  const w = await who(req, true); const role = w?.role || null; const me = { user: w ? { id: w.uid } : null };
  const actor = me.user?.id || null;
  const body = await req.json().catch(() => ({}));
  // uploaders and reviewers: only "check the Inbox again"; everything else here is for admins
  if (!(role === "owner" || role === "admin" || (role && body.action === "recheck"))) return new NextResponse("Forbidden", { status: 403 });
  const db = coreClient(actor);
  // browser runs: the admin's browser reads the site and brings the PDFs into storage; the server files them
  if (typeof body.action === "string" && body.action.startsWith("relay-")) {
    const rdb = coreClient(actor);
    try {
      if (body.action === "relay-pages") return NextResponse.json(await relayPages(rdb, String(body.sourceId), Array.isArray(body.pages) ? body.pages : []));
      if (body.action === "relay-pending") return NextResponse.json(await relayPending(rdb, String(body.sourceId), { match: body.match ? String(body.match) : undefined, limit: Number(body.limit) || 50 }));
      if (body.action === "relay-preview") return NextResponse.json(await relayPreview(rdb, String(body.sourceId), { match: body.match ? String(body.match) : undefined }));
      if (body.action === "relay-sheet") return NextResponse.json(await pdfSheet(String(body.path), { from: Number(body.from) || 1, to: Number(body.to) || undefined, cols: Number(body.cols) || undefined, width: Number(body.width) || undefined, crop: Number(body.crop) || undefined }));
      if (body.action === "relay-split") return NextResponse.json(await pdfSplit(rdb, { path: String(body.path), sourceUrl: String(body.sourceUrl || ""), parts: Array.isArray(body.parts) ? body.parts : [], thirdParty: !!body.thirdParty }));
      if (body.action === "relay-pdftext") return NextResponse.json(await pdfText(String(body.path), Number(body.from) || 1, Number(body.to) || undefined));
      if (body.action === "relay-page") return NextResponse.json(await pdfPage(String(body.path), Number(body.page) || 1, { width: Number(body.width) || undefined, box: Array.isArray(body.box) ? body.box.map(Number) : undefined }));
      if (body.action === "relay-figure") return NextResponse.json(await pdfFigure(rdb, String(body.path), Number(body.page) || 1, Array.isArray(body.box) ? body.box.map(Number) : []));
      if (body.action === "relay-content-paper") return NextResponse.json(await contentToPaper(rdb, { content: body.content, subject_id: String(body.subject_id || ""), year: Number(body.year), variant: String(body.variant || "Main exam"), language: String(body.language || "Hindi + English"), sourceUrl: String(body.sourceUrl || ""), dryRun: !!body.dryRun }));
      if (body.action === "relay-clean-subjects") {
        const r = await (await import("@/lib/subjectCleanup")).cleanSubjects(rdb, { apply: !!body.apply, category: body.category ? String(body.category) : undefined });
        if (r.applied) (await import("next/cache")).revalidateTag("catalog");
        return NextResponse.json(r);
      }
      if (body.action === "relay-pdfinfo") return NextResponse.json(await pdfInfo(String(body.path)));
      if (body.action === "relay-ag-list") return NextResponse.json(await aglasemList(String(body.path || "")));
      if (body.action === "relay-ag-doc") return NextResponse.json(await aglasemDoc(String(body.id || "")));
      if (body.action === "relay-imgsheet") return NextResponse.json(await imageSheet(Array.isArray(body.urls) ? body.urls.map(String) : [], { cols: Number(body.cols) || undefined, width: Number(body.width) || undefined, strip: body.strip || undefined }));
      if (body.action === "relay-ss-fetch") return NextResponse.json(await selfstudysFetch(String(body.page || "")));
      if (body.action === "relay-stored-paper") return NextResponse.json(await storedToPaper(rdb, { path: String(body.path || ""), from: Number(body.from) || undefined, to: Number(body.to) || undefined, subject_id: String(body.subject_id || ""), year: Number(body.year), variant: String(body.variant || "Main exam"), language: String(body.language || "Hindi + English"), sourceUrl: String(body.sourceUrl || "") }));
      if (body.action === "relay-imgstage") return NextResponse.json(await imagesStage({ urls: Array.isArray(body.urls) ? body.urls.map(String) : [], job: String(body.job || ""), offset: Number(body.offset) || 0 }));
      if (body.action === "relay-imgpaper") return NextResponse.json(await imagesToPaper(rdb, { urls: Array.isArray(body.urls) ? body.urls.map(String) : [], staged: body.staged ? { job: String(body.staged.job), count: Number(body.staged.count) } : undefined, subject_id: String(body.subject_id || ""), year: Number(body.year), variant: String(body.variant || "Main exam"), language: String(body.language || "Hindi + English"), sourceUrl: String(body.sourceUrl || ""), name: body.name ? String(body.name) : undefined, tag: body.tag ? String(body.tag) : undefined }));
      if (body.action === "relay-file") return NextResponse.json(await relayFile(rdb, { itemId: String(body.itemId), path: String(body.path) }));
      return NextResponse.json({ error: "unknown action" }, { status: 400 });
    } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  }
  if (body.action === "test") return test(coreClient(actor), body);
  // Inbox card thumbnail: the first page of a stored PDF, small (read from R2, no database reads)
  if (body.action === "thumb") {
    try { return NextResponse.json({ image: (await storedThumb(String(body.path), 400)).toString("base64") }, { headers: { "cache-control": "private, max-age=86400" } }); }
    catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 422 }); }
  }
  // Auto-fetch table: every source's counts in one query (it used to be 4 requests per source, one after another)
  if (body.action === "counts") { try {
    return NextResponse.json({ counts: await sourceCounts() });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); } }
  // what a rule would do to the Inbox before it is saved: nothing is written and no page is fetched
  if (body.action === "preview-rules") { try {
    return NextResponse.json(await previewRules(db, { sourceId: String(body.sourceId || ""),
      program_rules: Array.isArray(body.program_rules) ? (body.program_rules as Rule[]) : undefined,
      subject_rules: Array.isArray(body.subject_rules) ? (body.subject_rules as Rule[]) : undefined,
      limit: Number(body.limit) || undefined }));
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); } }
  // "Publish all waiting" in the Inbox, for one source: a batch at a time, the browser asks until nothing is left
  if (body.action === "approve-source") { try {
    if (!body.sourceId) return NextResponse.json({ error: "Pick a source first" }, { status: 400 });
    const r = await recheckReview(db, { sourceId: String(body.sourceId), limit: 100, approve: true });
    if (r.published) (await import("next/cache")).revalidateTag("catalog");
    return NextResponse.json(r);
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); } }
  if (body.action === "recheck") { try {
    const figures = await fixMissingFigures(db, { limit: 4, deadline: Date.now() + 40_000 }); // a few diagram fixes per tap (each reads pages with the AI)
    return NextResponse.json({ ...(await recheckReview(db, { limit: 200 })), figures });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); } }
  try { return NextResponse.json(await runCrawl(coreClient(actor), { sourceId: body.sourceId || undefined, budgetMs: 40_000, discover: body.discover !== false })); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}

// Dry run of a source: a saved one (sourceId) or the settings being edited (source). Reads pages, writes nothing.
async function test(db: ReturnType<typeof coreClient>, body: { sourceId?: string; source?: Partial<Source>; download?: boolean }) {
  try {
    let s = body.source as Source | undefined;
    if (body.sourceId) { const { data, error } = await db.from("crawl_sources").select("*").eq("id", body.sourceId).single(); if (error) throw new Error(error.message); s = { ...(data as Source), ...(body.source || {}) }; }
    if (!s?.url || !s.body_id) throw new Error("source needs a page URL and a board / exam");
    const defaults: Partial<Source> = { max_pages: 1, link_pattern: "\\.(pdf|zip)(\\?.*)?$", program_rules: [], variant_rules: [], subject_rules: [], default_variant: "Main exam", default_language: "English", auto_create_subjects: true };
    s = { ...defaults, ...s } as Source;
    return NextResponse.json(await testSource(db, s, { budgetMs: 45_000, download: !!body.download }));
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}
