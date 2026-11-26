import { NextResponse } from "next/server";
import { coreClient } from "@/lib/coreDb";
import { isStaffRequest } from "@/lib/storageAuth";
import { who } from "@/lib/whoServer";
const actorOf = async (req: Request) => (await who(req))?.uid || null;
import { storedPdf } from "@/lib/aiServer";
import { splitIfBundle } from "@/lib/crawler/bundle";
import { fileOne, loadCatalog, runCrawl, type Item, type RunSummary } from "@/lib/crawler/run";
import type { Source } from "@/lib/crawler/types";
import { SITE } from "@/lib/site";
import JSZip from "jszip";
import { savePaperFile, deletePaperFiles } from "@/lib/paperFiles";

// Admin: "Combined PDF" upload. One PDF that holds many papers (a whole course's papers for a year) is cut into single
// papers and each is filed under the chosen board / university — the same way the crawler files them — instead of
// landing in the Inbox as one lump. The admin's browser has already put the file in storage (presigned upload).
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const fail = (m: string, status = 400) => NextResponse.json({ error: m }, { status });

// one quiet source per board / university holds these uploads (link_pattern "^$": the crawler never reads any pages for it)
async function adminSource(sb: ReturnType<typeof coreClient>, bodyId: string): Promise<Source> {
  const { data: body } = await sb.from("bodies").select("id,name,short_name").eq("id", bodyId).single();
  if (!body) throw new Error("board / university not found");
  const name = `Admin uploads · ${body.short_name || body.name}`;
  const { data: have } = await sb.from("crawl_sources").select("*").eq("body_id", bodyId).eq("name", name).maybeSingle();
  if (have) return have as Source;
  const { data, error } = await sb.from("crawl_sources").insert({ name, url: `${SITE.url}/admin`, body_id: bodyId, link_pattern: "^$", max_pages: 1, auto_publish: true, auto_create_subjects: true, mode: "file", enabled: true, min_year: 1990,
    permission_note: "Combined PDFs uploaded by an admin; each paper inside is filed separately." }).select("*").single();
  if (error) throw new Error(error.message);
  return data as Source;
}

export async function POST(req: Request) {
  if (!(await isStaffRequest(req))) return fail("Not allowed", 403);
  const b = (await req.json().catch(() => ({}))) as { action?: string; path?: string; bodyId?: string; name?: string; sourceId?: string; itemId?: string };
  const sb = coreClient(await actorOf(req)); const t0 = Date.now();
  try {
    if (b.action === "continue") {
      if (!b.sourceId) return fail("missing source");
      const sum = await runCrawl(sb, { sourceId: b.sourceId, discover: false, budgetMs: 240_000, maxItems: 300 });
      return NextResponse.json({ summary: sum });
    }
    if (b.action === "skip") { // "To split": not a paper set worth keeping
      if (!b.itemId) return fail("missing item");
      const { data: x } = await sb.from("crawl_items").select("suggested").eq("id", b.itemId).eq("status", "split").maybeSingle();
      if (!x) return fail("Already handled", 409);
      await deletePaperFiles(sb, [(x.suggested as { split?: { path?: string } } | null)?.split?.path]);
      await sb.from("crawl_items").update({ status: "skipped", reason: "Skipped from “To split”", suggested: null, updated_at: new Date().toISOString() }).eq("id", b.itemId);
      return NextResponse.json({ ok: true });
    }
    let s: Source, it: Item, path: string, url: string;
    if (b.action === "item") {
      // a combined PDF the crawler set aside: split it under its own source / board, exactly like an upload
      if (!b.itemId) return fail("missing item");
      const { data: row } = await sb.from("crawl_items").select("id,source_id,url,entry,link_text,row_text,heading,reason,suggested,status").eq("id", b.itemId).maybeSingle();
      if (!row || row.status !== "split") return fail("This one was already sent (or is gone) — refresh the list", 409);
      path = String((row.suggested as { split?: { path?: string } } | null)?.split?.path || "");
      if (!/^r2\/auto\/relay\//.test(path)) return fail("The stored file is missing");
      const { data: src } = await sb.from("crawl_sources").select("*").eq("id", row.source_id).single();
      if (!src) return fail("Its source is gone");
      if (!(src as Source).enabled) return fail("Switch its source on in Auto-fetch first, then send it");
      s = src as Source; url = row.url;
      await sb.from("crawl_items").update({ status: "new", reason: "Sent to split", suggested: null, updated_at: new Date().toISOString() }).eq("id", row.id);
      it = { ...(row as Item), suggested: null };
    } else {
      path = String(b.path || ""); if (!/^r2\/auto\/relay\/[a-z0-9/_\-.]+\.(pdf|zip)$/i.test(path)) return fail("bad file path");
      if (!b.bodyId) return fail("Pick the board / university first");
      s = await adminSource(sb, b.bodyId);
      const name = String(b.name || "combined.pdf").replace(/[^\w .()\-]+/g, " ").slice(0, 120);
      url = `${SITE.url}/admin-upload/${Date.now()}/${encodeURIComponent(name)}`;
      const { data: row, error } = await sb.from("crawl_items").insert({ source_id: s.id, url, entry: "", link_text: name.replace(/\.pdf$/i, ""), heading: name.replace(/\.pdf$/i, "") }).select("id,source_id,url,entry,link_text,row_text,heading,reason,suggested").single();
      if (error || !row) throw new Error(error?.message || "could not record the upload");
      it = row as Item;
    }
    const bytes = await storedPdf(path);
    const { data: bodyRow } = await sb.from("bodies").select("name,short_name").eq("id", s.body_id).single();
    const bodyName = bodyRow?.short_name || bodyRow?.name || "body";
    const logs: string[] = [];
    if (b.action !== "item" && /\.zip$/i.test(path)) {
      // a ZIP (possibly with ZIPs inside): every PDF is kept in storage as its own item; the crawler then splits each
      // combined one and files every paper
      const pdfs: Array<{ name: string; read: () => Promise<Uint8Array> }> = [];
      const walk = async (z: JSZip, prefix: string, depth: number) => {
        for (const f of Object.values(z.files)) {
          if (f.dir || /__macosx/i.test(f.name)) continue;
          if (/\.pdf$/i.test(f.name)) pdfs.push({ name: prefix + f.name, read: () => f.async("uint8array") });
          else if (/\.zip$/i.test(f.name) && depth < 2) { try { await walk(await JSZip.loadAsync(await f.async("uint8array")), `${prefix}${f.name}/`, depth + 1); } catch { /* broken inner ZIP */ } }
        }
      };
      await walk(await JSZip.loadAsync(bytes), "", 0);
      if (!pdfs.length) return fail("This ZIP has no PDFs inside");
      for (const f of pdfs) {
        const kept = await savePaperFile(sb, `auto/${bodyName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}/bundles/${it.id.slice(0, 8)}/${f.name.replace(/[^\w.\-]+/g, "-").slice(-90)}`, await f.read());
        const { error: e2 } = await sb.from("crawl_items").insert({ source_id: s.id, url, entry: f.name.slice(0, 300), link_text: f.name.split("/").pop()!.replace(/\.pdf$/i, ""), heading: it.heading, suggested: { bundle: { path: kept } } });
        if (e2) { await deletePaperFiles(sb, [kept]); throw new Error(e2.message); }
      }
      await deletePaperFiles(sb, [path]);
      await sb.from("crawl_items").update({ status: "skipped", reason: `ZIP opened: ${pdfs.length} PDF(s), each checked for many papers and filed separately` }).eq("id", it.id);
      const left = Math.max(20_000, 270_000 - (Date.now() - t0));
      const sum = await runCrawl(sb, { sourceId: s.id, discover: false, budgetMs: left, maxItems: 500 });
      return NextResponse.json({ zip: pdfs.length, summary: sum, sourceId: s.id });
    }
    const split = await splitIfBundle(sb, it, s, bytes, bodyName, t0 + 150_000, (m) => logs.push(m), path);
    if (!split) {
      // just one paper after all: file it like any upload
      const { programs, subjects } = await loadCatalog(sb, [s.body_id]);
      const sum: RunSummary = { discovered: 0, published: 0, review: 0, skipped: 0, errors: 0, remaining: 0, notes: [] };
      await fileOne(sb, it, { url, link_text: it.link_text || "", row_text: it.row_text || "", heading: it.heading || "" }, s, programs, subjects, bodyName, new Uint8Array(0), false, sum, (m) => logs.push(m), { path, size: bytes.length });
      return NextResponse.json({ single: true, summary: sum, sourceId: s.id, notes: logs });
    }
    const { data: after } = await sb.from("crawl_items").select("status,reason,suggested").eq("id", it.id).single();
    const parts = ((after?.suggested as { bundle?: { parts?: unknown[] } } | null)?.bundle?.parts || []) as Array<{ from: number; to: number; title: string }>;
    if (after?.status === "new") return NextResponse.json({ checking: true, note: after.reason, sourceId: s.id }); // long scan: continues on the next runs
    // file the parts now with the time that is left (the scheduled crawler finishes any the request runs out of time for)
    const left = Math.max(20_000, 270_000 - (Date.now() - t0));
    const sum = await runCrawl(sb, { sourceId: s.id, discover: false, budgetMs: left, maxItems: 300 });
    return NextResponse.json({ parts, summary: sum, sourceId: s.id, notes: logs });
  } catch (e) { return fail((e as Error).message, 500); }
}
