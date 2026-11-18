import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getBinary, getText } from "./fetcher";
import { r2Delete, r2Put, r2Signed } from "../r2";

// Papers that a third-party site shows only as page images (AglaSem's viewer: one JPEG per page). Used when the scan
// itself is clean — the board's own paper, with no mark, link or watermark of the site on its pages. The site's own
// pages (its cover, ads) are left out by the person reviewing; the paper's pages go into one PDF unchanged.
// Pages are read the polite way (robots.txt respected, RewindBot user agent).

const HOSTS = new Set(["cdn.aglasem.com"]);
const MAX_IMG = 15 * 1024 * 1024;
const okUrl = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && HOSTS.has(x.host); } catch { return false; } };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "paper";

async function images(urls: string[]) {
  if (!urls.length || urls.length > 120) throw new Error("1–120 pages");
  for (const u of urls) if (!okUrl(u)) throw new Error(`not an allowed image address: ${u}`);
  const out: Uint8Array[] = new Array(urls.length);
  for (let i = 0; i < urls.length; i += 6) {
    const got = await Promise.all(urls.slice(i, i + 6).map((u) => getBinary(u, MAX_IMG)));
    got.forEach((b, k) => { out[i + k] = b; });
  }
  return out;
}

/** AglaSem: a listing page (/org/…) → its documents; a document id → title and page count. */
export async function aglasemList(path: string) {
  if (!/^\/org\/[a-z0-9\-/]+$/i.test(path)) throw new Error("bad listing path");
  const html = await getText(`https://docs.aglasem.com${path}`);
  const seen = new Map<string, string>();
  for (const m of html.matchAll(/href="(?:https:\/\/docs\.aglasem\.com)?\/view\/([0-9a-f-]{36})"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const t = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/Updated.*$/, "").trim();
    if (t && !seen.has(m[1])) seen.set(m[1], t);
  }
  return [...seen.entries()].map(([id, title]) => ({ id, title }));
}
export async function aglasemDoc(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("bad id");
  const html = await getText(`https://docs.aglasem.com/view/${id}`);
  const pages = Number((html.match(/"numberOfPages"\s*:\s*(\d+)/) || [])[1] || 0);
  const title = ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const urls = Array.from({ length: pages }, (_x, i) => `https://cdn.aglasem.com/aglasem-doc/${id}/${i + 1}.jpg`);
  return { id, title, pages, view: `https://docs.aglasem.com/view/${id}`, urls };
}

/** Thumbnails of the pages in one grid (row by row, in order), plus an optional enlarged strip of one page. */
export async function imageSheet(urls: string[], o: { cols?: number; width?: number; strip?: { index: number; from: number; to: number; width?: number } } = {}) {
  const sharp = (await import("sharp")).default;
  const bufs = await images(urls);
  const cols = Math.min(12, Math.max(1, o.cols || 8)), w = Math.min(500, Math.max(80, o.width || 160));
  const tiles = await Promise.all(bufs.map((b) => sharp(Buffer.from(b)).resize({ width: w }).flatten({ background: "#ffffff" }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: "#c00000" }).jpeg({ quality: 70 }).toBuffer({ resolveWithObject: true })));
  const tw = w + 8, th = Math.max(...tiles.map((t) => t.info.height));
  const rows = Math.ceil(tiles.length / cols);
  const parts: Array<{ input: Buffer; left: number; top: number }> = tiles.map((t, k) => ({ input: t.data, left: (k % cols) * tw, top: Math.floor(k / cols) * th }));
  let height = rows * th, width = cols * tw;
  if (o.strip && bufs[o.strip.index]) {
    const sw = Math.min(1400, o.strip.width || 1000);
    const img = sharp(Buffer.from(bufs[o.strip.index])).resize({ width: sw }).flatten({ background: "#ffffff" });
    const meta = await img.clone().jpeg().toBuffer({ resolveWithObject: true });
    const top = Math.floor(meta.info.height * Math.max(0, Math.min(1, o.strip.from))), bottom = Math.ceil(meta.info.height * Math.max(0, Math.min(1, o.strip.to)));
    const strip = await sharp(meta.data).extract({ left: 0, top, width: meta.info.width, height: Math.max(10, bottom - top) }).jpeg({ quality: 80 }).toBuffer({ resolveWithObject: true });
    parts.push({ input: strip.data, left: 0, top: height + 8 });
    height += strip.info.height + 8; width = Math.max(width, strip.info.width);
  }
  const out = await sharp({ create: { width, height, channels: 3, background: "#dddddd" } }).composite(parts).jpeg({ quality: 72 }).toBuffer();
  return { pages: urls.length, image: out.toString("base64") };
}

// Long papers: the site is read politely (one request every ~1.2 s), so 40 pages would outlast one server call. The pages are
// first copied into temporary storage a few at a time, then the PDF is built from there in one quick call.
const tmpKey = (job: string, n: number) => `r2/auto/relay/tmp/${job}/${String(n).padStart(3, "0")}.jpg`;
const okJob = (j: string) => /^[a-z0-9-]{6,60}$/.test(j);
export async function imagesStage(b: { urls: string[]; job: string; offset: number }) {
  if (!okJob(b.job)) throw new Error("bad job id");
  if (b.urls.length > 12) throw new Error("at most 12 pages per call");
  const bufs = await images(b.urls);
  for (let k = 0; k < bufs.length; k++) await r2Put(tmpKey(b.job, b.offset + k), bufs[k], "image/jpeg");
  return { staged: bufs.length };
}
async function readStaged(job: string, count: number) {
  if (!okJob(job) || !(count >= 1 && count <= 120)) throw new Error("bad staged pages");
  const out: Uint8Array[] = new Array(count);
  for (let i = 0; i < count; i += 8) {
    const got = await Promise.all(Array.from({ length: Math.min(8, count - i) }, async (_x, k) => {
      const r = await fetch(await r2Signed(tmpKey(job, i + k), { expires: 300 }), { cache: "no-store" });
      if (!r.ok) throw new Error(`staged page ${i + k + 1} missing`); return new Uint8Array(await r.arrayBuffer());
    }));
    got.forEach((b, k) => { out[i + k] = b; });
  }
  return out;
}

/** The chosen pages → one PDF (each page the site's image, unchanged) → filed as a paper. */
export async function imagesToPaper(sb: SupabaseClient, b: { urls: string[]; staged?: { job: string; count: number }; subject_id: string; year: number; variant: string; language: string; sourceUrl: string; name?: string; tag?: string }) {
  if (!/^https:\/\//.test(b.sourceUrl)) throw new Error("source address missing");
  if (!(Number.isInteger(b.year) && b.year >= 1990 && b.year <= new Date().getFullYear())) throw new Error("bad year");
  const { data: subj } = await sb.from("subjects").select("id").eq("id", b.subject_id).maybeSingle();
  if (!subj) throw new Error("subject not found");
  const bufs = b.staged ? await readStaged(b.staged.job, b.staged.count) : await images(b.urls);
  const sharp = (await import("sharp")).default;
  const { jsPDF } = await import("jspdf");
  let doc: InstanceType<typeof jsPDF> | null = null;
  for (const buf of bufs) {
    const meta = await sharp(Buffer.from(buf)).metadata();
    const jpg = meta.format === "jpeg" ? Buffer.from(buf) : await sharp(Buffer.from(buf)).jpeg({ quality: 90 }).toBuffer();
    const W = 595.28, H = Math.round((W * (meta.height || 842)) / (meta.width || 595)) || 842;
    if (!doc) doc = new jsPDF({ unit: "pt", format: [W, H], orientation: H >= W ? "portrait" : "landscape", compress: true });
    else doc.addPage([W, H], H >= W ? "portrait" : "landscape");
    doc.addImage(new Uint8Array(jpg), "JPEG", 0, 0, W, H, undefined, "NONE");
  }
  const data = new Uint8Array(doc!.output("arraybuffer"));
  const file_path = `r2/auto/relay/${slug(b.tag || "site")}/${slug(b.name || "paper")}-${Math.random().toString(36).slice(2, 8)}.pdf`;
  await r2Put(file_path, data);
  const { data: paper, error } = await sb.from("papers").insert({ subject_id: b.subject_id, year: b.year, variant: b.variant, language: b.language, file_path, file_size: data.byteLength, source_url: b.sourceUrl, origin: "third_party", verified: false, published: true }).select("id").single();
  if (b.staged) for (let i = 0; i < b.staged.count; i++) await r2Delete(tmpKey(b.staged.job, i)).catch(() => {});
  if (error) { await r2Delete(file_path).catch(() => {}); return { status: error.code === "23505" ? "already on the site" : error.message }; }
  return { status: "published", paper_id: paper.id, size: data.byteLength, pages: bufs.length };
}

/** Pages that carry the site's mark (watermark, link, its own typed copy): only the questions are kept — the AI reader
 *  retypes them from the page images (diagrams cut out of the pages), credited to the source. Published only when the
 *  result passes the same quality bar as other retyped papers; otherwise nothing is saved and the reason is returned. */
export async function imagesRetype(sb: SupabaseClient, b: { chunk?: number; staged: { job: string; count: number }; subject_id: string; year: number; variant: string; sourceUrl: string; sourceName: string }) {
  const { readWithAI, aiEnabled } = await import("../rebuild/ai");
  const { scoreContent } = await import("../rebuild/parse");
  const { cropFigures, missingFigures } = await import("../rebuild/figures");
  if (!aiEnabled()) throw new Error("AI reader is not set up");
  if (!(Number.isInteger(b.year) && b.year >= 1990 && b.year <= new Date().getFullYear())) throw new Error("bad year");
  const { data: subj } = await sb.from("subjects").select("id").eq("id", b.subject_id).maybeSingle();
  if (!subj) throw new Error("subject not found");
  const t0 = Date.now();
  const bufs = await readStaged(b.staged.job, b.staged.count);
  const sharp = (await import("sharp")).default;
  // smaller pages keep the request light; text stays readable at 1100 px
  const imgs = await Promise.all(bufs.map(async (x) => ({ mime: "image/jpeg", data: (await sharp(Buffer.from(x)).resize({ width: 1100, withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer()).toString("base64") })));
  const cleanup = async () => { for (let i = 0; i < b.staged.count; i++) await r2Delete(tmpKey(b.staged.job, i)).catch(() => {}); };
  // A long bilingual paper written out in one answer overflows the model's output limit, so it is read a few pages at a
  // time and the sections are joined back together (a question cut across two reads keeps its fuller copy).
  const CH = Math.max(1, Math.min(imgs.length, b.chunk || (imgs.length > 4 ? 3 : imgs.length)));
  let content: import("../rebuild/types").PaperContent | null = null; let model = "";
  for (let start = 0; start < imgs.length; start += CH) {
    const part = imgs.slice(start, start + CH);
    const left = 280_000 - (Date.now() - t0); if (left < 25_000) return { status: "ai failed", reason: "ran out of time" };
    const ai = await readWithAI({ images: part, pages: part.length }, Math.min(left - 5000, 120_000));
    if ("error" in ai) return { status: "ai failed", reason: `pages ${start + 1}–${start + part.length}: ${ai.error}`.slice(0, 400) };
    if (!ai.isPaper && start === 0) { await cleanup(); return { status: "skipped", reason: "AI: not a question paper" }; }
    model = ai.model; const c = ai.content;
    for (const sec of c.sections) for (const q of sec.questions) for (const f of [...(q.figures || []), ...(q.parts || []).flatMap((x) => x.figures || []), ...(q.alt?.figures || [])]) if (f.page) f.page += start;
    if (!content) { content = c; continue; }
    for (const sec of c.sections) {
      const last = content.sections[content.sections.length - 1];
      if (last && (!sec.title || sec.title === last.title)) {
        const tail = last.questions[last.questions.length - 1], head = sec.questions[0];
        if (tail && head && tail.n === head.n) { if ((head.text || "").length > (tail.text || "").length || (head.options?.length || 0) > (tail.options?.length || 0)) last.questions[last.questions.length - 1] = head; sec.questions.shift(); }
        last.questions.push(...sec.questions);
      } else content.sections.push(sec);
    }
    if (!content.instructions.length && c.instructions.length) content.instructions = c.instructions;
  }
  if (!content) return { status: "ai failed", reason: "no pages" };
  content.pages = imgs.length; content.by = "ai"; content.source = { name: b.sourceName, url: b.sourceUrl };
  const ai = { model };
  scoreContent(content);
  if (missingFigures(content)) { try { await cropFigures(sb, content, imgs); } catch { /* reported by the score */ } scoreContent(content); }
  const q = content.quality!;
  const good = q.score >= 70 && !q.garbled && q.questions >= 3 && !missingFigures(content);
  if (!good) { await cleanup(); return { status: "not good enough", reason: `quality ${q.score}/100, ${q.questions} questions${q.garbled ? ", garbled" : ""}${missingFigures(content) ? ", diagrams missing" : ""}; ${q.notes.join("; ")}`.slice(0, 300) }; }
  const language = content.lang === "hi" ? "Hindi" : content.lang === "bi" ? "Hindi + English" : "English";
  const { data: paper, error } = await sb.from("papers").insert({ subject_id: b.subject_id, year: b.year, variant: b.variant, language, content, origin: "third_party", verified: false, source_url: b.sourceUrl, published: true }).select("id").single();
  await cleanup();
  if (error) return { status: error.code === "23505" ? "already on the site" : error.message };
  return { status: "published", paper_id: paper.id, questions: q.questions, score: q.score, model: ai.model, secs: Math.round((Date.now() - t0) / 1000) };
}

// SelfStudys: each paper page names its PDF (/sitepdfs/<id>). The server reads the page and the PDF the polite way
// (robots.txt respected) and keeps the PDF in the browser-run folder for review; nothing is published here.
export async function selfstudysFetch(page: string) {
  const u = new URL(page);
  if (u.host !== "www.selfstudys.com" || !/^\/books\/[a-z0-9/_%-]+\/\d+$/i.test(u.pathname)) throw new Error("not a SelfStudys paper page");
  const html = await getText(u.toString());
  const pdf = (html.match(/https:\/\/www\.selfstudys\.com\/sitepdfs\/[A-Za-z0-9_-]+/) || [])[0];
  if (!pdf) return { status: "no pdf on page" };
  const bytes = await getBinary(pdf, 60 * 1024 * 1024);
  let isPdf = false; for (let i = 0; i + 4 < Math.min(1024, bytes.length); i++) if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46) { isPdf = true; break; }
  if (!isPdf) return { status: "not a PDF", pdf };
  const mupdf = await import("mupdf"); const d = mupdf.Document.openDocument(bytes, "application/pdf"); const pages = d.countPages(); d.destroy?.();
  const path = `r2/auto/relay/selfstudys/${slug(u.pathname.split("/").slice(-2).join("-"))}-${Math.random().toString(36).slice(2, 8)}.pdf`;
  await r2Put(path, bytes);
  return { status: "stored", path, pdf, pages, size: bytes.length };
}

/** A PDF already in the browser-run folder → filed as a paper (third-party copy, only when its pages are clean).
 *  from/to (1-based) leave out the site's own pages; the paper's pages themselves are not changed. */
export async function storedToPaper(sb: SupabaseClient, b: { path: string; from?: number; to?: number; subject_id: string; year: number; variant: string; language: string; sourceUrl: string; name?: string }) {
  if (!/^r2\/auto\/relay\/[a-z0-9/_\-.]+\.pdf$/i.test(b.path)) throw new Error("file is not in the browser-run folder");
  if (!/^https:\/\//.test(b.sourceUrl)) throw new Error("source address missing");
  if (!(Number.isInteger(b.year) && b.year >= 1990 && b.year <= new Date().getFullYear())) throw new Error("bad year");
  const { data: subj } = await sb.from("subjects").select("id").eq("id", b.subject_id).maybeSingle();
  if (!subj) throw new Error("subject not found");
  let file_path = b.path; let size = 0;
  if (b.from || b.to) {
    const r = await fetch(await r2Signed(b.path, { expires: 300 }), { cache: "no-store" }); if (!r.ok) throw new Error(`stored file missing (${r.status})`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    const mupdf = await import("mupdf"); const d = mupdf.Document.openDocument(bytes, "application/pdf"); const n = d.countPages(); d.destroy?.();
    const from = Math.max(1, b.from || 1), to = Math.min(n, b.to || n); if (to < from) throw new Error("bad page range");
    const { partFromBytes } = await import("./pdfsplit");
    const part = await partFromBytes(bytes, from, to);
    file_path = b.path.replace(/\.pdf$/, `-p${from}-${to}.pdf`); await r2Put(file_path, part); size = part.byteLength;
    await r2Delete(b.path).catch(() => {});
  } else {
    const r = await fetch(await r2Signed(b.path, { expires: 120 }), { method: "HEAD", cache: "no-store" }); size = Number(r.headers.get("content-length") || 0);
  }
  const { data: paper, error } = await sb.from("papers").insert({ subject_id: b.subject_id, year: b.year, variant: b.variant, language: b.language, file_path, file_size: size || null, source_url: b.sourceUrl, origin: "third_party", verified: false, published: true }).select("id").single();
  if (error) { await r2Delete(file_path).catch(() => {}); return { status: error.code === "23505" ? "already on the site" : error.message }; }
  return { status: "published", paper_id: paper.id, size };
}

/** A paper retyped by hand (questions only, no answers): checked like other retyped papers, then filed as third-party. */
export async function contentToPaper(sb: SupabaseClient, b: { content: import("../rebuild/types").PaperContent; subject_id: string; year: number; variant: string; language: string; sourceUrl: string; dryRun?: boolean }) {
  const { scoreContent } = await import("../rebuild/parse");
  const c = b.content;
  if (!c || c.v !== 1 || !Array.isArray(c.sections) || !c.sections.length) throw new Error("content missing");
  if (!/^https:\/\//.test(b.sourceUrl)) throw new Error("source address missing");
  if (!(Number.isInteger(b.year) && b.year >= 1990 && b.year <= new Date().getFullYear())) throw new Error("bad year");
  const { data: subj } = await sb.from("subjects").select("id").eq("id", b.subject_id).maybeSingle();
  if (!subj) throw new Error("subject not found");
  const q = scoreContent(c);
  if (b.dryRun) return { status: "checked", quality: q };
  const { data: paper, error } = await sb.from("papers").insert({ subject_id: b.subject_id, year: b.year, variant: b.variant, language: b.language, content: c, origin: "third_party", verified: false, source_url: b.sourceUrl, published: true }).select("id").single();
  if (error) return { status: error.code === "23505" ? "already on the site" : error.message, quality: q };
  return { status: "published", paper_id: paper.id, quality: q };
}
