import JSZip from "jszip";
import type { Db } from "@/lib/coreDb";
import { extractLinks } from "./extract";
import { ADAPTERS } from "./adapters";
import { classify, norm, ruleSubject, snapName, tidyLabel } from "./classify";
import { courseKey as sameCourse, isCourse, pickCourse } from "../courses";
import { bedCourse } from "./bed";
import { cleanSubjectName } from "../subjectName";
import { canRender, getBinary, getRendered, getText } from "./fetcher";

/** A source's list page: read plainly; if no paper links are found and this run has the browser (crawl job), read it
 *  again with the browser — the list may be drawn by JavaScript. ignore_robots: the owner gave written permission. */
async function listPage(page: string, s: Source) {
  const opt = { skipRobots: !!s.ignore_robots };
  const r = extractLinks(await getText(page, opt), page, s);
  if (r.links.length || !canRender()) return { ...r, rendered: false };
  const html = await getRendered(page, opt).catch((e) => { console.log(`browser read skipped (${page}): ${(e as Error).message.slice(0, 120)}`); return ""; });
  if (!html) return { ...r, rendered: false }; // the browser couldn't open it: keep what the plain read found
  const b = extractLinks(html, page, s);
  return { ...(b.links.length || b.pages.length > r.pages.length ? b : r), rendered: b.links.length > 0 };
}
import type { Link, ProgramRow, Source, SubjectRow, Rule } from "./types";
import { pdfLines } from "../rebuild/extract";
import { parsePaper, scoreContent } from "../rebuild/parse";
import { cutFiguresFromPdf, missingFigures } from "../rebuild/figures";
import { aiEnabled, readWithAI } from "../rebuild/ai";
import type { PaperContent } from "../rebuild/types";
import { savePaperFile, deletePaperFiles } from "../paperFiles";
import { d1JobStop } from "../d1";
import { firstHead, looksCombined, splitIfBundle, type Head } from "./bundle";
import { storedPdf } from "../aiServer";
import { checkPrint, rememberPrint, backfillPrints } from "../prints";
let runDeadline = 0; // the AI reader may only use what is left of this run
let aiOut = false;    // the AI key hit its usage limit: stop starting papers, keep the rest queued

const BUCKET = "papers";
const MAX_PDF = 60 * 1024 * 1024, MAX_ZIP = 80 * 1024 * 1024;
const isRar = (b: Uint8Array) => b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72 && b[3] === 0x21; // "Rar!"
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const rand = () => Math.random().toString(36).slice(2, 10);

export type Item = { id: string; source_id: string; url: string; entry: string; link_text: string | null; row_text: string | null; heading: string | null; reason?: string | null; suggested?: Record<string, unknown> | null };
export type RunOptions = { sourceId?: string; budgetMs?: number; maxItems?: number; discover?: boolean; log?: (s: string) => void };
export type RunSummary = { discovered: number; published: number; review: number; skipped: number; errors: number; remaining: number; notes: string[] };

// A PDF starts with "%PDF-", but readers accept it anywhere in the first 1 KB, and some official files begin with a blank
// line (JEE Advanced 2017 Paper 1). The file is kept exactly as published.
function looksLikePdf(b: Uint8Array) {
  const n = Math.min(b.length - 4, 1024);
  for (let i = 0; i < n; i++) if (b[i] === 0x25 && b[i + 1] === 0x50 && b[i + 2] === 0x44 && b[i + 3] === 0x46) return true;
  return false;
}
// Programs and subjects of the given bodies, read in full: the database returns at most 1,000 rows per request, and a
// run over every source covers more subjects than that (a subject missing here sends its papers to the Inbox as
// "subject not recognised").
export async function loadCatalog(sb: Db, bodyIds: string[]) {
  const programs: ProgramRow[] = []; const subjects: SubjectRow[] = [];
  for (let i = 0; i < bodyIds.length; i += 100) {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("programs").select("id,body_id,name").eq("active", true).in("body_id", bodyIds.slice(i, i + 100)).order("id").range(from, from + 999);
      if (error) throw new Error(error.message); programs.push(...((data || []) as ProgramRow[])); if (!data || data.length < 1000) break;
    }
  }
  const pids = programs.map((p) => p.id);
  for (let i = 0; i < pids.length; i += 100) {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("subjects").select("id,program_id,name,code").eq("active", true).in("program_id", pids.slice(i, i + 100)).order("id").range(from, from + 999);
      if (error) throw new Error(error.message); subjects.push(...((data || []) as SubjectRow[])); if (!data || data.length < 1000) break;
    }
  }
  return { programs, subjects };
}

// a site whose every file holds many papers (adapter_cfg split: "auto" in scripts/sources.ts)
const cfgOf = (s: Source) => (s.adapter_state as { cfg?: { split?: string; header?: string; names?: string[] } } | null)?.cfg;
const splitCfg = (s: Source) => cfgOf(s)?.split;
const splitAuto = (s: Source) => splitCfg(s) === "auto";
// papers named by their own printed header, never by the file's name (adapter_cfg header: "rtu", read free: bundle.core rtuHead)
const rtu = (s: Source) => cfgOf(s)?.header === "rtu";

// A combined PDF found by the crawler waits in admin → "To split" (kept in storage), and the admin sends it to the
// combined-PDF splitter with one click. Admin uploads, checks already under way, and sources marked split: "auto" are
// split straight away; split: "never" is a site whose long scans are each one paper (JAC's 36-page booklets).
async function holdOrSplit(sb: Db, it: Item, s: Source, bytes: Uint8Array, body: string, log: (m: string) => void, kept?: string): Promise<boolean> {
  const started = (it.suggested as { bundle?: { flags?: unknown } } | null)?.bundle?.flags;
  if (s.link_pattern === "^$" || started || splitAuto(s)) return splitIfBundle(sb, it, s, bytes, body, runDeadline, log, kept, rtu(s));
  if (splitCfg(s) === "never") return false;
  const c = await looksCombined(bytes); if (!c.yes) return false;
  const slug = (it.link_text || "combined").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "combined";
  const path = await savePaperFile(sb, `auto/relay/split/${it.id.slice(0, 8)}-${slug}.pdf`, bytes);
  if (kept && kept !== path) await deletePaperFiles(sb, [kept]);
  await sb.from("crawl_items").update({ status: "split", reason: `Combined PDF · ${c.pages} pages — waiting in “To split”`, suggested: { split: { path, pages: c.pages, size: bytes.length } }, updated_at: new Date().toISOString() }).eq("id", it.id);
  log(`combined PDF (${c.pages} pages) set aside for splitting`);
  return true;
}

// One crawl run: (1) read source pages and record new links, (2) download and file as many new links as the time budget allows.
export async function runCrawl(sb: Db, opts: RunOptions = {}): Promise<RunSummary> {
  const deadline = Date.now() + (opts.budgetMs ?? 50_000); runDeadline = deadline; aiOut = false; const log = opts.log || (() => {});
  const sum: RunSummary = { discovered: 0, published: 0, review: 0, skipped: 0, errors: 0, remaining: 0, notes: [] };
  // the day's D1 reads and writes are shared with the website: past the crawler's share, stop (checked every ~2 minutes),
  // and at the start do nothing at all (not even load the catalogue)
  let budgetAt = 0, stopWhy: string | null = null;
  const overBudget = async () => {
    if (stopWhy) return true; if (Date.now() - budgetAt < 120_000) return false;
    budgetAt = Date.now(); stopWhy = await d1JobStop();
    if (stopWhy) { sum.notes.push(`Stopped early: ${stopWhy} — the rest continues tomorrow`); log(`D1: ${stopWhy}; stopping`); }
    return !!stopWhy;
  };
  if (await overBudget()) return sum;
  let q = sb.from("crawl_sources").select("*").eq("enabled", true);
  if (opts.sourceId) q = q.eq("id", opts.sourceId);
  const { data: srcs, error } = await q; if (error) throw new Error(error.message);
  // longest-unread first, so with many sources each run reaches different ones and none is starved
  const sources = ((srcs || []) as Source[]).sort((a, b) => String((a as { last_run_at?: string }).last_run_at || "").localeCompare(String((b as { last_run_at?: string }).last_run_at || "")));
  if (!sources.length) { sum.notes.push("No enabled sources."); return sum; }

  // 1) Discover
  if (opts.discover !== false) for (const s of sources) {
    if (Date.now() > deadline || await overBudget()) break;
    if (s.link_pattern === "^$") continue; // admin "Combined PDF" uploads: nothing to read on the web
    try {
      const reader = s.adapter ? ADAPTERS[s.adapter] : null;
      if (s.adapter && !reader) throw new Error(`unknown site reader "${s.adapter}"`);
      if (reader) {
        // a form-based site: its reader finds the paper addresses (with a share of this run's time), then they are recorded as usual
        const r = await reader(s, Math.min(deadline - 15_000, Date.now() + (s.adapter === "tree" ? 150_000 : 30_000)), log);
        let found = 0;
        for (let i = 0; i < r.links.length; i += 300) {
          const rows = r.links.slice(i, i + 300).map((l) => ({ source_id: s.id, url: l.url, entry: "", link_text: l.link_text, row_text: l.row_text, heading: l.heading }));
          const { data, error: e } = await sb.from("crawl_items").upsert(rows, { onConflict: "url,entry", ignoreDuplicates: true }).select("id");
          if (e) throw new Error(e.message); found += data?.length || 0;
        }
        sum.discovered += found;
        await sb.from("crawl_sources").update({ adapter_state: r.state, last_run_at: new Date().toISOString(), last_status: `${r.note}; ${found} new link(s)` }).eq("id", s.id);
        log(`${s.name}: ${found} new links`);
        continue;
      }
      const queue = [s.url]; const visited = new Set<string>(); let found = 0;
      while (queue.length && visited.size < s.max_pages && Date.now() < deadline) {
        const page = queue.shift()!; if (visited.has(page)) continue; visited.add(page);
        const { links, pages, rendered } = await listPage(page, s); if (rendered) log(`${s.name}: ${page} read with the browser`);
        for (const p of pages) if (!visited.has(p)) queue.push(p);
        for (let i = 0; i < links.length; i += 300) {
          const rows = links.slice(i, i + 300).map((l) => ({ source_id: s.id, url: l.url, entry: "", link_text: l.link_text, row_text: l.row_text, heading: l.heading }));
          const { data, error: e } = await sb.from("crawl_items").upsert(rows, { onConflict: "url,entry", ignoreDuplicates: true }).select("id");
          if (e) throw new Error(e.message); found += data?.length || 0;
        }
      }
      sum.discovered += found;
      await sb.from("crawl_sources").update({ last_run_at: new Date().toISOString(), last_status: `Read ${visited.size} page(s), ${found} new link(s)` }).eq("id", s.id);
      log(`${s.name}: ${found} new links`);
    } catch (e) {
      sum.errors++; sum.notes.push(`${s.name}: ${(e as Error).message}`);
      await sb.from("crawl_sources").update({ last_run_at: new Date().toISOString(), last_status: `Error: ${(e as Error).message}` }).eq("id", s.id);
    }
  }

  // 2) Process new links
  const byId = new Map(sources.map((s) => [s.id, s]));
  const bodyIds = [...new Set(sources.map((s) => s.body_id))];
  const { data: bodies } = await sb.from("bodies").select("id,name,short_name").in("id", bodyIds);
  const { programs, subjects } = await loadCatalog(sb, bodyIds);
  const bodyName = (id: string) => { const b = (bodies || []).find((x) => x.id === id); return b?.short_name || b?.name || "body"; };

  let n = 0; const maxItems = opts.maxItems ?? 25;
  // start a paper only when there is time to finish it: retyping with the AI needs ~25 s, filing an official PDF much less
  const reserve = (sid?: string) => (aiEnabled() && !aiOut && (sid ? byId.get(sid)?.mode === "rebuild" : sources.some((x) => x.mode === "rebuild")) ? 25_000 : 8000);
  const minReserve = 8000;
  const PARALLEL = 6; // papers read at the same time (each site still gets its own gap between downloads, see fetcher)
  // a few items from every source in turn, so one big archive (thousands of BIT links) doesn't hold up all the others;
  // each source's items come straight off its (source_id, status) index — a handful of rows read, never the whole queue
  const SEL = "id,source_id,url,entry,link_text,row_text,heading,reason,suggested";
  let active = opts.sourceId ? [opts.sourceId].filter((x) => byId.has(x)) : [...byId.keys()];
  const tried = new Set<string>();
  // How far down each source's queue this run has already got. Without it every turn asked for the head of the queue
  // again and threw away what it had already handled, so one long run read the same rows over and over — the database's
  // heaviest read after the paper list (346M rows a day). Asking for "after the last one I took" reads each row once.
  const after = new Map<string, string>();
  while (Date.now() < deadline - minReserve && n < maxItems && active.length) {
    if (await overBudget()) break;
    const per = await Promise.all(active.map(async (sid) => {
      // in id order from where this source left off, so a row is never handed out twice in one run
      const last = after.get(sid);
      let q = sb.from("crawl_items").select(SEL).eq("status", "new").eq("source_id", sid).order("id").limit(4);
      if (last) q = q.gt("id", last);
      // AI used up: keep going with papers that have a text layer; the ones that need AI wait for the reset
      if (aiOut) q = q.or('reason.is.null,reason.not.like."Waiting: AI*"');
      const { data } = await q; const got = (data || []) as Item[];
      const fresh = got.filter((x) => !tried.has(x.id)).slice(0, 2);
      if (fresh.length) after.set(sid, fresh[fresh.length - 1].id); // the ones past these stay for the next turn
      return { sid, fresh, done: !fresh.length }; // nothing new left here this run (or only items that already had their turn)
    }));
    active = per.filter((x) => !x.done).map((x) => x.sid);
    const batch: Item[] = []; for (let i = 0; i < 2; i++) for (const x of per) if (x.fresh[i]) batch.push(x.fresh[i]);
    if (!batch.length) break;
    batch.forEach((x) => tried.add(x.id));
    const queue = [...(batch as Item[])];
    const worker = async () => {
      for (;;) {
        const it = queue.shift(); if (!it || Date.now() > deadline - reserve(it.source_id) || n >= maxItems) return; n++;
        const s = byId.get(it.source_id); if (!s) continue;
        try { await processItem(sb, it, s, programs, subjects, bodyName(s.body_id), sum, log); }
        catch (e) {
          const msg = (e as Error).message; const blocked = /robots\.txt/i.test(msg);
          if (blocked) sum.skipped++; else sum.errors++;
          await sb.from("crawl_items").update({ status: blocked ? "skipped" : "error", reason: msg.slice(0, 300), updated_at: new Date().toISOString() }).eq("id", it.id);
        }
      }
    };
    const before = n;
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    if (n === before) break; // nothing could be started (out of time for these): don't ask the database again and again
  }
  // how many are still queued, counted only up to 1,001 (a full count reads every queued row — 10,000+ — on each run)
  // still queued, counted only up to 101 (a count reads every row it counts; the admin shows "100+")
  let rq = sb.from("crawl_items").select("id").eq("status", "new").limit(101);
  if (opts.sourceId) rq = rq.eq("source_id", opts.sourceId);
  sum.remaining = ((await rq).data || []).length;
  // fingerprints of older papers (duplicate check): a few per round while time is left
  if (Date.now() < deadline - 15_000) { try { const b = await backfillPrints({ limit: 10, deadline: deadline - 8_000 }); if (b.done) sum.notes.push(`Fingerprinted ${b.done} older paper(s) for the duplicate check`); } catch (e) { log(`prints: ${(e as Error).message}`); } }
  // diagram backfill scans every retyped paper: only in the long daily run, never in each admin "Run" round
  if (!opts.sourceId && (opts.budgetMs ?? 0) > 300_000 && Date.now() < deadline - 40_000) {
    try { const f = await fixMissingFigures(sb, { limit: 8, deadline, log }); if (f.fixed || f.pulled) sum.notes.push(`Diagrams: ${f.fixed} paper(s) fixed, ${f.pulled} taken offline until checked`); }
    catch (e) { sum.notes.push(`Diagram backfill: ${(e as Error).message}`); }
  }
  // 60 a run left 22,000 papers needing a year to clear. Re-checking is cheap — no page is fetched, the rows are
  // already here — and nothing is published unless the classifier is confident AND the source allows it, so a wrong
  // rule still stops at the Inbox rather than going live.
  if (Date.now() < deadline - 3000) {
    try { const r = await recheckReview(sb, { sourceId: opts.sourceId, limit: 500, log }); if (r.published) { sum.published += r.published; sum.notes.push(`${r.published} paper(s) from the Inbox filed by the latest rules`); } }
    catch (e) { sum.notes.push(`Inbox re-check: ${(e as Error).message}`); }
  }
  if (aiOut) sum.notes.push("AI usage limit reached — papers with a text layer were still read; scanned ones stay queued and continue when the limit resets");
  return sum;
}

// Papers waiting in the Inbox are sorted again with the latest rules (a new "UX → B.Ed" rule, a new course or subject).
// Uses the text already read from each paper — no download, no AI. Runs after every crawl and from the admin "Re-check" button.
export async function recheckReview(sb: Db, opts: { sourceId?: string; limit?: number; approve?: boolean; log?: (s: string) => void } = {}) {
  const log = opts.log || (() => {}); const out = { checked: 0, published: 0, still: 0 };
  // retyped papers (content) and official PDFs kept for review (file_path)
  let q = sb.from("crawl_items").select("id,source_id,url,entry,link_text,row_text,heading,reason,content,file_path,file_size").eq("status", "review").not("source_id", "is", null).or("content.not.is.null,file_path.not.is.null").order("updated_at").limit(opts.limit ?? 150);
  if (opts.sourceId) q = q.eq("source_id", opts.sourceId);
  // an admin said yes to everything that only waits for that yes: those papers alone, as if the source published by itself
  const WAITING = "Waiting for approval"; if (opts.approve) q = q.eq("reason", WAITING);
  const { data: items, error } = await q; if (error) throw new Error(error.message);
  if (!items?.length) return out;
  const srcIds = [...new Set(items.map((i) => i.source_id as string))];
  const { data: srcs } = await sb.from("crawl_sources").select("*").in("id", srcIds);
  const byId = new Map(((srcs || []) as Source[]).map((x) => [x.id, x]));
  const bodyIds = [...new Set(((srcs || []) as Source[]).map((x) => x.body_id))];
  const { programs, subjects } = await loadCatalog(sb, bodyIds);
  for (const raw of items) {
    const it = raw as Item & { content: PaperContent | null; file_path: string | null; file_size: number | null }; const s = byId.get(it.source_id); if (!s) continue; out.checked++;
    const link: Link = { url: it.url, link_text: it.link_text || "", row_text: it.row_text || "", heading: it.heading || "" };
    const g = classify(link, it.entry || "", s, programs, subjects);
    if (!it.content) {
      // an official PDF already stored: file it once the latest rules recognise it
      const now = new Date().toISOString();
      // a file's name says nothing here (header-named sites), and a likely copy needs a person's eye: both stay in the Inbox
      if (!it.file_path || rtu(s) || /looks like a paper already/.test(it.reason || "")) { out.still++; continue; }
      if (!g.confident || !(s.auto_publish || opts.approve)) { await sb.from("crawl_items").update({ reason: g.confident ? WAITING : g.reason, suggested: g }).eq("id", it.id); out.still++; continue; }
      let subject_id = g.subject_id;
      if (!subject_id && g.subject_name && s.auto_create_subjects) {
        const { data: made, error: e } = await sb.from("subjects").upsert({ program_id: g.program_id, name: g.subject_name }, { onConflict: "program_id,name" }).select("id,program_id,name,code").single();
        if (e || !made) { out.still++; continue; }
        subject_id = made.id; subjects.push(made as SubjectRow);
      }
      const { data: paper, error: pe } = await sb.from("papers").insert({ subject_id, year: g.year, variant: g.variant, language: g.language || s.default_language, file_path: it.file_path, file_size: it.file_size, source_url: it.url, source_id: s.id, published: true }).select("id").single();
      if (pe) {
        if (pe.code === "23505") { await deletePaperFiles(sb, [it.file_path]); await sb.from("crawl_items").update({ status: "skipped", reason: "Already on the site", file_path: null, suggested: g, updated_at: now }).eq("id", it.id); out.still++; continue; }
        if (opts.approve) await sb.from("crawl_items").update({ reason: `Couldn't publish: ${pe.message}`.slice(0, 300) }).eq("id", it.id); // not picked again and again
        out.still++; continue;
      }
      await sb.from("crawl_items").update({ status: "published", reason: null, paper_id: paper.id, suggested: { ...g, subject_id }, updated_at: now }).eq("id", it.id);
      out.published++; log(`re-check filed ${g.subject_name || subject_id} ${g.year}`); continue;
    }
    await nameFromPaper(sb, it as Item & { content: PaperContent }, s, g, it.content, programs, subjects);
    const qy = it.content.quality; const good = g.confident && !!qy && qy.score >= REBUILD_MIN_SCORE && !qy.garbled && qy.questions >= 3;
    const now = new Date().toISOString();
    if (!good || !s.auto_publish) {
      const why = [g.confident ? "" : g.reason, qy && qy.score < REBUILD_MIN_SCORE ? `quality ${qy.score}/100` : "", ...(qy?.notes || [])].filter(Boolean).join("; ");
      await sb.from("crawl_items").update({ reason: `Retyped — check before publishing${why ? `: ${why}` : ""}`.slice(0, 300), suggested: g }).eq("id", it.id);
      out.still++; continue;
    }
    let subject_id = g.subject_id;
    if (!subject_id && g.subject_name && s.auto_create_subjects) {
      const { data: made, error: e } = await sb.from("subjects").upsert({ program_id: g.program_id, name: g.subject_name }, { onConflict: "program_id,name" }).select("id,program_id,name,code").single();
      if (e || !made) { out.still++; continue; }
      subject_id = made.id; subjects.push(made as SubjectRow);
    }
    const language = it.content.lang === "hi" ? "Hindi" : it.content.lang === "bi" ? "Hindi + English" : s.default_language;
    const { data: paper, error: pe } = await sb.from("papers").insert({ subject_id, year: g.year, variant: g.variant, language, content: it.content, origin: "third_party", verified: false, source_url: it.url, source_id: s.id, published: true }).select("id").single();
    if (pe) {
      // same subject, year and session already live: could be a second part or a duplicate — a person decides
      if (pe.code === "23505") { await sb.from("crawl_items").update({ reason: "Retyped — check before publishing: a paper with the same subject, year and session is already live (duplicate or another part?)", suggested: g }).eq("id", it.id); out.still++; continue; }
      out.still++; continue;
    }
    await sb.from("crawl_items").update({ status: "published", reason: null, paper_id: paper.id, suggested: { ...g, subject_id }, updated_at: now }).eq("id", it.id);
    out.published++; log(`re-check published ${g.subject_name || subject_id} ${g.year}`);
  }
  return out;
}

/** What a rule would do to the Inbox, before it is saved.
 *
 *  One admin cannot read 50,000 papers, and does not know every university's courses. But a university usually writes
 *  the course and subject into its own link text ("3696-BSc-Anatomy and Applied Botany"), so one rule can file
 *  thousands at once. The danger is a rule that looks right and files them wrongly, so this runs the real classifier
 *  over the real stored rows with the candidate rules applied, changes nothing, and reports what would happen plus
 *  examples both ways. Nothing is written and no page is fetched.
 */
export async function previewRules(sb: Db, o: { sourceId: string; program_rules?: Rule[]; subject_rules?: Rule[]; limit?: number; sample?: number }) {
  const { data: srcs } = await sb.from("crawl_sources").select("*").eq("id", o.sourceId).limit(1);
  const base = ((srcs || []) as Source[])[0]; if (!base) throw new Error("No source with that id.");
  for (const r of [...(o.program_rules || []), ...(o.subject_rules || [])]) // a bad pattern must say so, not throw later
    try { new RegExp(r.match, "i"); } catch { throw new Error(`That pattern isn't valid: ${r.match}`); }
  const s: Source = { ...base, ...(o.program_rules ? { program_rules: o.program_rules } : {}), ...(o.subject_rules ? { subject_rules: o.subject_rules } : {}) };
  const sample = Math.min(o.sample ?? 8, 25);
  const { data: items } = await sb.from("crawl_items").select("id,url,entry,link_text,row_text,heading")
    .eq("status", "review").eq("source_id", o.sourceId).limit(Math.min(o.limit ?? 2000, 5000));
  const { programs, subjects } = await loadCatalog(sb, [s.body_id]);
  const named = new Map(subjects.map((x) => [x.id, x.name]));
  const out = { checked: 0, wouldFile: 0, wouldInventSubject: 0, stillStuck: 0,
    wouldFileExamples: [] as Array<{ link: string; course: string | null; subject: string | null; year: number | null }>,
    wouldInventExamples: [] as Array<{ link: string; subject: string }>,
    stillStuckExamples: [] as Array<{ link: string; why: string }> };
  for (const it of (items || []) as Array<{ url: string; entry: string | null; link_text: string | null; row_text: string | null; heading: string | null }>) {
    out.checked++;
    const g = classify({ url: it.url, link_text: it.link_text || "", row_text: it.row_text || "", heading: it.heading || "" }, it.entry || "", s, programs, subjects);
    const hasSubject = !!g.subject_id || !!(g.subject_name && s.auto_create_subjects);
    const link = (it.link_text || it.url).slice(0, 90);
    // no rule matched, so classify fell back to the raw link text: a digit in the name means a paper code came with
    // it, and filing that would create a subject called something like "5804-Internal"
    const invented = !g.subject_id && !!g.subject_name && /\d/.test(g.subject_name);
    if (g.confident && hasSubject && g.year && invented) {
      out.wouldInventSubject++;
      if (out.wouldInventExamples.length < sample) out.wouldInventExamples.push({ link, subject: g.subject_name! });
    } else if (g.confident && hasSubject && g.year) {
      out.wouldFile++;
      if (out.wouldFileExamples.length < sample) out.wouldFileExamples.push({ link, course: programs.find((x) => x.id === g.program_id)?.name || null, subject: g.subject_id ? named.get(g.subject_id) || null : g.subject_name, year: g.year });
    } else {
      out.stillStuck++;
      if (out.stillStuckExamples.length < sample) out.stillStuckExamples.push({ link, why: (g.confident ? (hasSubject ? "year not found" : "no subject") : g.reason).slice(0, 80) });
    }
  }
  return out;
}

// Backfill: papers read before the crawler could cut diagrams. Downloads the PDF again (only the diagrams are kept),
// cuts the figures and re-scores. Inbox papers that come out complete are then filed by recheckReview; a live paper that
// still can't show its diagram is taken offline and sent to the Inbox, so students never meet a "see the original" dead end.
export async function fixMissingFigures(sb: Db, opts: { limit?: number; deadline?: number; log?: (s: string) => void } = {}) {
  const log = opts.log || (() => {}); const deadline = opts.deadline ?? Date.now() + 50_000;
  const out = { fixed: 0, still: 0, pulled: 0, skipped: 0 };
  const tried = (c: PaperContent) => /\bbackfill\b/.test(c.figLog || "");
  const { data: srcs } = await sb.from("crawl_sources").select("*"); const byId = new Map(((srcs || []) as Source[]).map((x) => [x.id, x]));
  const work = async (url: string, sourceId: string | null, content: PaperContent) => {
    const s = sourceId ? byId.get(sourceId) : undefined;
    const bytes = await getBinary(url, MAX_PDF, { skipRobots: !!s?.ignore_robots });
    if (!looksLikePdf(bytes)) throw new Error("not a PDF");
    const r = await cutFiguresFromPdf(sb, content, bytes, { useAI: aiEnabled(), budgetMs: Math.max(15_000, Math.min(60_000, deadline - Date.now() - 5000)) });
    content.figLog = `backfill · ${r.log}`.slice(0, 1500); scoreContent(content);
    return !missingFigures(content);
  };
  // 1) Inbox
  const MISSING = "%figure(s) missing%"; // set by scoreContent on papers with a diagram that isn't cut out yet
  const { data: items } = await sb.from("crawl_items").select("id,url,entry,source_id,content").eq("status", "review").not("source_id", "is", null).filter("content->quality->>notes", "ilike", MISSING).order("updated_at").limit(50);
  for (const it of (items || []) as Array<{ id: string; url: string; entry: string; source_id: string; content: PaperContent }>) {
    if (Date.now() > deadline - 25_000 || out.fixed + out.still >= (opts.limit ?? 10)) break;
    if (!missingFigures(it.content) || tried(it.content) || it.entry) { continue; }
    try { const ok = await work(it.url, it.source_id, it.content); await sb.from("crawl_items").update({ content: it.content }).eq("id", it.id); if (ok) out.fixed++; else out.still++; log(`figures ${ok ? "fixed" : "still missing"}: ${it.url}`); }
    catch (e) { out.skipped++; it.content.figLog = `backfill · error: ${(e as Error).message}`.slice(0, 300); await sb.from("crawl_items").update({ content: it.content }).eq("id", it.id); }
  }
  // 2) Live papers
  const { data: live } = await sb.from("papers").select("id,source_url,source_id,content").eq("published", true).eq("origin", "third_party").not("source_url", "is", null).filter("content->quality->>notes", "ilike", MISSING).limit(50);
  for (const p of (live || []) as Array<{ id: string; source_url: string; source_id: string | null; content: PaperContent }>) {
    if (Date.now() > deadline - 25_000 || out.fixed + out.still >= (opts.limit ?? 10)) break;
    if (!missingFigures(p.content) || tried(p.content)) continue;
    let ok = false;
    try { ok = await work(p.source_url, p.source_id, p.content); } catch (e) { p.content.figLog = `backfill · error: ${(e as Error).message}`.slice(0, 300); }
    if (ok) { await sb.from("papers").update({ content: p.content }).eq("id", p.id); out.fixed++; log(`live paper fixed: ${p.id}`); continue; }
    // can't show the diagram: offline + back to the Inbox (approving it there puts it live again)
    await sb.from("papers").update({ content: p.content, published: false }).eq("id", p.id);
    await sb.from("crawl_items").update({ status: "review", content: p.content, reason: "Taken offline: a diagram could not be cut from the original — check before publishing", updated_at: new Date().toISOString() }).eq("paper_id", p.id);
    out.pulled++; out.still++; log(`live paper pulled back: ${p.id}`);
  }
  return out;
}

async function processItem(sb: Db, it: Item, s: Source, programs: ProgramRow[], subjects: SubjectRow[], body: string, sum: RunSummary, log: (s: string) => void) {
  const link: Link = { url: it.url, link_text: it.link_text || "", row_text: it.row_text || "", heading: it.heading || "" };
  // the file's type: from its address, or from the query when the address is a download script ("…/download?file=x/BA-101.pdf")
  const u0 = new URL(it.url); const path = (/\.[a-z0-9]{2,4}$/i.test(u0.pathname) ? u0.pathname : u0.pathname + decodeURIComponent(u0.search)).toLowerCase();
  const done = (patch: Record<string, unknown>) => sb.from("crawl_items").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", it.id);

  // one paper cut out of a combined PDF: its pages are already in storage, with what its header says
  const part = (it.suggested as { part?: { path: string; size: number; head?: Head | null } } | null)?.part;
  if (/(^| · )pages \d+-\d+$/.test(it.entry) && part?.path) {
    // the header was only guessed (the AI was busy when the file was split): ask again, or wait for the next round,
    // so a part is never published under a made-up name
    if (part.head?.guess && s.mode !== "rebuild") {
      const h = aiOut ? undefined : await firstHead(await storedPdf(part.path), runDeadline, rtu(s));
      if (!h) { aiOut = true; sum.skipped++; await done({ status: "new", reason: "Waiting: AI to read the paper's header" }); return; }
      part.head = h;
    }
    if (s.mode === "rebuild") {
      const bytes = await storedPdf(part.path);
      try { await fileOne(sb, it, link, s, programs, subjects, body, bytes, false, sum, log, undefined, part.head || undefined); }
      finally { await deletePaperFiles(sb, [part.path]); } // third-party sources keep only the retyped version
    } else await fileOne(sb, it, link, s, programs, subjects, body, new Uint8Array(0), false, sum, log, { path: part.path, size: part.size }, part.head || (rtu(s) ? {} : undefined));
    return;
  }

  // a PDF from a ZIP whose combined-PDF check takes several runs: it waits in storage
  const keptMember = it.entry ? (it.suggested as { bundle?: { path?: string } } | null)?.bundle?.path : undefined;
  if (keptMember) {
    const bytes = await storedPdf(keptMember);
    if (await holdOrSplit(sb, it, s, bytes, body, log, keptMember)) return;
    const head = await firstHead(bytes, runDeadline, rtu(s)) || (rtu(s) ? {} : undefined);
    if (s.mode === "rebuild") { try { await fileOne(sb, it, link, s, programs, subjects, body, bytes, true, sum, log, undefined, head); } finally { await deletePaperFiles(sb, [keptMember]); } }
    else await fileOne(sb, it, link, s, programs, subjects, body, new Uint8Array(0), true, sum, log, { path: keptMember, size: bytes.length }, head);
    return;
  }

  if ((path.endsWith(".zip") || path.endsWith(".rar")) && !it.entry) {
    const raw = await getBinary(it.url, MAX_ZIP, { skipRobots: !!s.ignore_robots });
    // every PDF inside, also inside ZIPs packed in this ZIP (two levels: "2023.zip/BA Hons.zip/History.pdf")
    const pdfs: Array<{ name: string; read: () => Promise<Uint8Array> }> = [];
    const walk = async (z: JSZip, prefix: string, depth: number) => {
      for (const f of Object.values(z.files)) {
        if (f.dir || /__macosx/i.test(f.name)) continue;
        if (/\.pdf$/i.test(f.name)) pdfs.push({ name: prefix + f.name, read: () => f.async("uint8array") });
        else if (/\.zip$/i.test(f.name) && depth < 2) { try { await walk(await JSZip.loadAsync(await f.async("uint8array")), `${prefix}${f.name}/`, depth + 1); } catch { /* broken inner ZIP */ } }
      }
    };
    if (isRar(raw)) { // RAR sets (some universities pack a year's papers this way)
      const { createExtractorFromData } = await import("node-unrar-js");
      const ex = await createExtractorFromData({ data: raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer });
      for (const f of ex.extract({ files: (h) => !h.flags.directory && /\.(pdf|zip)$/i.test(h.name) }).files) {
        const bytes = f.extraction; if (!bytes) continue; const name = f.fileHeader.name.replace(/\\/g, "/");
        if (/\.pdf$/i.test(name)) pdfs.push({ name, read: async () => bytes });
        else { try { await walk(await JSZip.loadAsync(bytes), `${name}/`, 1); } catch { /* broken inner ZIP */ } }
      }
    } else await walk(await JSZip.loadAsync(raw), "", 0);
    if (!pdfs.length) { sum.skipped++; await done({ status: "skipped", reason: "Archive has no PDFs" }); return; }
    let opened = 0;
    for (const f of pdfs) {
      // out of time: the ZIP stays queued; next run skips the PDFs already recorded and carries on
      if (Date.now() > runDeadline - 9000) { await done({ status: "new", reason: `ZIP: ${opened} of ${pdfs.length} PDFs opened — continuing next run` }); return; }
      const { data: child } = await sb.from("crawl_items").upsert({ source_id: s.id, url: it.url, entry: f.name, link_text: it.link_text, row_text: it.row_text, heading: it.heading }, { onConflict: "url,entry", ignoreDuplicates: true }).select("id").maybeSingle();
      opened++;
      if (!child) continue; // already handled earlier
      const bytes = await f.read();
      const member = { ...it, id: child.id, entry: f.name, suggested: null };
      try {
        // a PDF in the ZIP can itself hold many papers: split it like any combined PDF
        if (looksLikePdf(bytes) && await holdOrSplit(sb, member, s, bytes, body, log)) continue;
        await fileOne(sb, member, link, s, programs, subjects, body, bytes, pdfs.length > 1, sum, log, undefined, looksLikePdf(bytes) ? await firstHead(bytes, runDeadline, rtu(s)) || (rtu(s) ? {} : undefined) : undefined);
      } catch (e) {
        sum.errors++; await sb.from("crawl_items").update({ status: "error", reason: (e as Error).message.slice(0, 300), updated_at: new Date().toISOString() }).eq("id", child.id);
      }
    }
    sum.skipped++; await done({ status: "skipped", reason: `Archive opened: ${pdfs.length} PDF(s) filed separately` });
    return;
  }
  if (!path.endsWith(".pdf") && !it.entry) {
    sum.skipped++; await done({ status: "skipped", reason: `Unsupported file type (${path.split(".").pop()})` }); return;
  }
  // a combined PDF being checked over several runs may already be in our storage (browser runs)
  const kept = (it.suggested as { bundle?: { path?: string } } | null)?.bundle?.path;
  const bytes = kept ? await storedPdf(kept) : await getBinary(it.url, MAX_PDF, { skipRobots: !!s.ignore_robots });
  // many papers in one file: cut it into single papers, each filed as its own item
  if (!it.entry && looksLikePdf(bytes) && await holdOrSplit(sb, it, s, bytes, body, log, kept)) return;
  // admin uploads have no page around them to say what they are: the paper's own header does
  // a file named only by its code ("BAHI-302", "[2501001204010005]"): the paper's header gives the subject's name
  const named = (link.link_text || decodeURIComponent(new URL(it.url).pathname.split("/").pop() || "")).replace(/\.pdf$/i, "");
  const codeOnly = named.replace(/\b[A-Z]{1,8}\s?[-(]?\s?[A-Z]?\d[\dA-Z()\-]*\b|[\d\[\]()\-_.\s]+/g, " ").replace(/[^A-Za-z]/g, "").length < 3;
  let head = (s.link_pattern === "^$" || rtu(s)) && looksLikePdf(bytes) ? await firstHead(bytes, runDeadline, rtu(s)) || (rtu(s) ? {} : undefined) : undefined;
  if (!head && codeOnly && looksLikePdf(bytes)) { const h = await firstHead(bytes, runDeadline); if (h?.subject) head = { ...h, subject_only: true }; }
  await fileOne(sb, it, link, s, programs, subjects, body, bytes, false, sum, log, undefined, head);
}

// stored: the PDF is already in storage (brought in through the admin's own browser for sites that refuse our server);
// it was checked to be a PDF there, and is filed exactly like a downloaded one.
export async function fileOne(sb: Db, it: Item, link: Link, s: Source, programs: ProgramRow[], subjects: SubjectRow[], body: string, bytes: Uint8Array, multi: boolean, sum: RunSummary, log: (s: string) => void, stored?: { path: string; size: number }, hint?: Head) {
  const done = (patch: Record<string, unknown>) => sb.from("crawl_items").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", it.id);
  if (!stored && !looksLikePdf(bytes)) {
    // form-based sites (JPSC) answer "too many requests" with their web page instead of the file: try again later, 3 times
    const tries = Number(/Retry (\d+)/.exec(it.reason || "")?.[1] || 0);
    if (s.adapter && tries < 3) { sum.skipped++; await done({ status: "new", reason: `Retry ${tries + 1}: the site sent a web page instead of the PDF (busy?)` }); return; }
    sum.skipped++; await done({ status: "skipped", reason: "Not a PDF" }); return;
  }
  const g = classify(link, it.entry, s, programs.filter((p) => p.body_id === s.body_id), subjects);
  if (hint) await applyHint(sb, g, hint, s, programs, subjects, it.entry);
  // exam bodies with many exams (state commissions): a rule with program_id "@heading" files the paper under the exam
  // named in its heading (made when new), e.g. "Combined Technical Services Examination (Diploma / ITI level)"
  if (!g.program_id && (s.program_rules as Rule[]).some((r) => r.program_id === "@heading")) {
    const exam = tidyLabel(examName(it.heading || ""));
    if (exam.length >= 4) {
      let p = programs.find((x) => x.body_id === s.body_id && norm(x.name) === norm(exam));
      if (!p) { const { data } = await sb.from("programs").upsert({ body_id: s.body_id, name: exam, level: "exam" }, { onConflict: "body_id,name" }).select("id,body_id,name").single(); if (data) { p = data as ProgramRow; programs.push(p); } }
      if (p) {
        g.program_id = p.id;
        const same = g.subject_name ? subjects.find((x) => x.program_id === p!.id && norm(x.name) === norm(g.subject_name!)) : undefined;
        if (same) { g.subject_id = same.id; g.subject_name = null; }
        g.reason = g.reason.split(", ").filter((x) => x && x !== "class/course not recognised").join(", "); g.confident = !g.reason;
      }
    }
  }
  // two exam sessions in one year (Nov–Dec and May–June 2020): the session goes in the name so both papers can be filed
  const session = sessionOf([hint?.exam, it.entry, safeDecode(it.url), it.heading, it.link_text]);
  const subjName = subjects.find((x) => x.id === g.subject_id)?.name || g.subject_name || "";
  if (multi && !rtu(s) && !/\bset\b/i.test(g.variant)) {
    // "65-1-1 Accountancy.pdf" → "Set 65-1-1": keep what tells the sets apart, drop the subject name.
    let stem = it.entry.split("/").pop()!.replace(/\.pdf$/i, "").replace(/[_]+/g, " ");
    for (const w of subjName.split(/\s+/).filter((x) => x.length > 2)) stem = stem.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), "");
    stem = stem.replace(/\s{2,}/g, " ").replace(/^[\s\-–·.]+|[\s\-–·.]+$/g, "").slice(0, 40);
    // only real set codes ("65-1-1", "Set B") tell papers apart; anything else in a file name is not a session label
    if (/^[\d\-\/.\s]+$/.test(stem) && /\d/.test(stem)) g.variant = `${g.variant} · Set ${stem}`;
    else if (/^set\s*[-–]?\s*[a-z0-9]{1,3}$/i.test(stem)) g.variant = `${g.variant} · ${stem.replace(/^set\s*[-–]?\s*/i, "Set ")}`;
  }
  if (s.mode === "rebuild") { if (stored) throw new Error("third-party sources are retyped, not stored"); await rebuildOne(sb, it, s, g, subjName, programs, subjects, bytes, sum, log, done, session); return; }
  withSession(g, session);
  // the same paper already on the site? An identical file is skipped; a near copy (another scan, a re-saved file) goes to
  // the Inbox with a link to the one it looks like, so a person decides (lib/prints.ts)
  // a stored file (a part cut from a combined PDF, a browser run) is read from storage: its bytes are not passed in
  const print = await checkPrint(stored ? await storedPdf(stored.path) : bytes).catch(() => null);
  if (print?.same) {
    if (stored) await deletePaperFiles(sb, [stored.path]);
    sum.skipped++; await done({ status: "skipped", reason: `Same file as a paper already on the site (/paper/${print.same})`, suggested: g }); return;
  }
  // the same paper again in another of this site's combined files (a common paper printed in every course's file)
  // (a printed code already says which paper it is: a common paper is then filed under each branch that sat it)
  if (print?.like && splitAuto(s) && (print.like.d <= 2 || hint?.exam_code)) {
    const { data: twin } = await sb.from("papers").select("source_id").eq("id", print.like.ref).maybeSingle();
    if ((twin as { source_id?: string } | null)?.source_id === s.id) {
      if (hint?.exam_code) print.like = undefined; else {
      if (stored) await deletePaperFiles(sb, [stored.path]);
      sum.skipped++; await done({ status: "skipped", reason: `Same paper as one already filed from this site (/paper/${print.like.ref})`, suggested: g }); return;
      }
    }
  }
  // a checked list: every shift has the same cover page, so a look-alike first page says nothing
  // (split "never": each file is one named paper, and the sets of one subject share their cover)
  if (print?.like && (s.adapter === "list" || splitCfg(s) === "never")) print.like = undefined;
  if (print?.like) { g.confident = false; g.reason = [g.reason, `looks like a paper already on the site (/paper/${print.like.ref}) — same paper?`].filter(Boolean).join(", "); }
  const file_path = stored ? stored.path : await savePaperFile(sb, `auto/${slug(body)}/${g.year || "unknown"}/${slug(subjName || "paper")}-${rand()}.pdf`, bytes);
  const fileSize = stored ? stored.size : bytes.length;

  if (g.confident && s.auto_publish) {
    // a new course is made only now, for a paper that is really filed (one read and never used left 200 empty courses behind)
    if (!g.program_id && g.program_name) {
      const { data: made, error } = await sb.from("programs").upsert({ body_id: s.body_id, name: g.program_name, active: true }, { onConflict: "body_id,name" }).select("id,body_id,name").single();
      if (error) throw new Error(error.message);
      g.program_id = made.id; g.program_name = null; if (!programs.some((x) => x.id === made.id)) programs.push(made as ProgramRow);
    }
    let subject_id = g.subject_id;
    if (!subject_id && g.subject_name && s.auto_create_subjects) {
      const { data: made, error } = await sb.from("subjects").upsert({ program_id: g.program_id, name: g.subject_name }, { onConflict: "program_id,name" }).select("id,program_id,name,code").single();
      if (error) throw new Error(error.message);
      subject_id = made.id; subjects.push(made as SubjectRow);
    }
    const { data: paper, error } = await sb.from("papers").insert({ subject_id, year: g.year, variant: g.variant, language: g.language || s.default_language, file_path, file_size: fileSize, source_url: it.url, source_id: s.id, published: true, ...(s.ignore_robots ? { origin: "third_party", verified: false } : {}) }).select("id").single(); // ignore_robots: another website's copy, with its owner's permission — the page says so
    if (error) {
      await deletePaperFiles(sb, [file_path]);
      if (error.code === "23505") { sum.skipped++; await done({ status: "skipped", reason: "Already on the site", suggested: g }); return; }
      throw new Error(error.message);
    }
    sum.published++; log(`published ${subjName || g.subject_name} ${g.year} (${g.variant})`);
    if (print) await rememberPrint(paper.id, print);
    await done({ status: "published", reason: null, paper_id: paper.id, file_path, file_size: fileSize, suggested: { ...g, subject_id } });
  } else {
    sum.review++;
    await done({ status: "review", reason: g.reason || "Waiting for approval", file_path, file_size: fileSize, suggested: g });
  }
}

// Third-party sources: read the questions out of the PDF and store our own retyped version.
// The source file itself is never stored or republished.
const REBUILD_MIN_SCORE = 70;
async function rebuildOne(sb: Db, it: Item, s: Source, g: ReturnType<typeof classify>, subjName: string, programs: ProgramRow[], subjects: SubjectRow[], bytes: Uint8Array, sum: RunSummary, log: (s: string) => void, done: (patch: Record<string, unknown>) => PromiseLike<unknown>, session = "") {
  let content: PaperContent | undefined; let lines: Awaited<ReturnType<typeof pdfLines>>["lines"] = []; let pages = 1;
  try { ({ lines, pages } = await pdfLines(bytes)); } catch { /* scanned or odd PDF: the AI reader can still see it */ }
  // Free first: when the PDF has a text layer and the rule reader gets a clean result, no AI call is spent.
  let rules: PaperContent | undefined;
  if (lines.length >= 12) { try { rules = parsePaper(lines, pages); rules.by = "rules"; } catch { /* AI may still read it */ } }
  const rq = rules?.quality; const rulesGood = !!rq && rq.score >= REBUILD_MIN_SCORE && !rq.garbled && rq.questions >= 3;
  if (rulesGood) content = rules;
  // The AI reader looks at the PDF itself, so scanned papers work too. It only gets what is left of this run.
  const left = runDeadline - Date.now() - 6000; let aiErr = aiOut ? "AI usage limit reached (quota)" : left > 15000 ? "" : "no time left in this round";
  if (!content && !aiOut && aiEnabled() && left > 15000 && bytes.length < 15 * 1024 * 1024) {
    const text = lines.length ? lines.reduce((a, l, i) => a + (i && l.page !== lines[i - 1].page ? `\n--- page ${l.page} ---\n` : "\n") + l.text, "") : undefined;
    const ai = await readWithAI({ images: [{ mime: "application/pdf", data: Buffer.from(bytes).toString("base64") }], text, pages,
      toImages: async () => (await import("../rebuild/render")).pdfToImages(bytes, { maxPages: 12, width: 1200 }) }, Math.min(left, 45_000));
    if (!("error" in ai)) {
      if (!ai.isPaper) { sum.skipped++; await done({ status: "skipped", reason: "AI: not a question paper", suggested: g }); return; }
      if (ai.content.sections.length) { content = ai.content; content.by = "ai"; scoreContent(content); }
    } else { aiErr = ai.error; log(`AI read failed: ${ai.error}`); }
  }
  if (!content) {
    if (aiEnabled() && /quota|exhausted|429|rate.?limit/i.test(aiErr)) {
      // the key is out of quota for now: not this paper's fault, so no retry is used up; it waits for the reset
      aiOut = true; sum.skipped++; await done({ status: "new", reason: "Waiting: AI usage limit reached" }); return;
    }
    if (lines.length < 12) {
      // AI busy or out of time: put it back at the end of the queue and try again (up to 3 times) instead of filing it.
      const tries = Number(/AI retry (\d+)/.exec(it.reason || "")?.[1] || 0);
      if (aiEnabled() && tries < 3) { sum.skipped++; await done({ status: "new", reason: `AI retry ${tries + 1}: ${aiErr || "no answer"}`.slice(0, 300), created_at: new Date().toISOString() }); return; }
      sum.review++; await done({ status: "review", reason: `Scanned PDF — the AI reader could not read it${aiErr ? ` (${aiErr})` : ""}`.slice(0, 300), suggested: g }); return;
    }
    try { content = rules || parsePaper(lines, pages); content.by = "rules"; }
    catch (e) { sum.errors++; await done({ status: "error", reason: `Could not read PDF: ${(e as Error).message}`.slice(0, 300), suggested: g }); return; }
  }
  try { content.source = { name: new URL(it.url).hostname.replace(/^www\./, ""), url: s.url }; } catch { /* keep going */ }
  // Diagrams: cut them out of the PDF's pages and put them under their questions (a paper missing one never goes live on its own).
  if (missingFigures(content) && runDeadline - Date.now() > 20_000) {
    try { const r = await cutFiguresFromPdf(sb, content, bytes, { useAI: aiEnabled() && !aiOut, budgetMs: Math.min(60_000, runDeadline - Date.now() - 8000) }); content.figLog = r.log; log(`figures: ${r.log}`); }
    catch (e) { content.figLog = `figure error: ${(e as Error).message}`.slice(0, 300); }
    scoreContent(content);
  }
  await nameFromPaper(sb, it, s, g, content, programs, subjects);
  withSession(g, session || sessionOf([content.meta?.examName]));
  const q = content.quality!;
  const good = g.confident && q.score >= REBUILD_MIN_SCORE && !q.garbled && q.questions >= 3; // long-answer papers can have only 3–4 questions
  if (good && s.auto_publish) {
    let subject_id = g.subject_id;
    if (!subject_id && g.subject_name && s.auto_create_subjects) {
      const { data: made, error } = await sb.from("subjects").upsert({ program_id: g.program_id, name: g.subject_name }, { onConflict: "program_id,name" }).select("id,program_id,name,code").single();
      if (error) throw new Error(error.message);
      subject_id = made.id; subjects.push(made as SubjectRow);
    }
    const language = content.lang === "hi" ? "Hindi" : content.lang === "bi" ? "Hindi + English" : s.default_language;
    const { data: paper, error } = await sb.from("papers").insert({ subject_id, year: g.year, variant: g.variant, language, content, origin: "third_party", verified: false, source_url: it.url, source_id: s.id, published: true }).select("id").single();
    if (error) {
      if (error.code === "23505") { sum.skipped++; await done({ status: "skipped", reason: "Already on the site", suggested: g }); return; }
      throw new Error(error.message);
    }
    sum.published++; log(`retyped ${subjName || g.subject_name} ${g.year}: ${q.questions} questions`);
    await done({ status: "published", reason: null, paper_id: paper.id, content, suggested: { ...g, subject_id } });
  } else {
    sum.review++;
    const why = [g.confident ? "" : g.reason, q.score < REBUILD_MIN_SCORE ? `quality ${q.score}/100` : "", ...q.notes].filter(Boolean).join("; ");
    await done({ status: "review", reason: `Retyped — check before publishing${why ? `: ${why}` : ""}`.slice(0, 300), content, suggested: g });
  }
}

// Crawled links often say only "Download PDF". The file name ("b-ed-2-sem-teaching-of-physical-science-tc-203-2025.pdf")
// and what the AI read on the paper itself (course, subject, semester, year) give the real names.
const SMALL = /^(and|of|in|the|for|with|to|a|an|on|at|by|it)$/;
const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
const courseKey = (x: string) => x.toLowerCase().replace(/\(.*?\)/g, " ").replace(/\bsem(ester)?\b.*$/, "").replace(/[^a-z]/g, "");
// course codes in file names that are safe to trust, with how to show a new one
const COURSES: Record<string, string> = { ug: "UG", pg: "PG", btech: "B.Tech", diploma: "Diploma", bba: "BBA", bca: "BCA", bed: "B.Ed", llb: "LLB", llm: "LLM", mba: "MBA", mca: "MCA", ba: "B.A.", bsc: "B.Sc.", bcom: "B.Com.", ma: "M.A.", msc: "M.Sc.", mcom: "M.Com.", fyugp: "FYUGP" };
const MARK = /^(code|core|cc|ge|dse|sec|aecc|aec|mj|mn|mdc|vac|sa|paper|set|part|v\d)$/;
// short forms used in file names and paper headers
const ABBR: Array<[RegExp, string]> = [[/^(p|pol)-sc(?=-|$)/, "political-science"], [/^hist(?=-|$)/, "history"], [/^eco(?=-|$)/, "economics"], [/^eng(?=-|$)/, "english"],
  [/^phy(?=-|$)/, "physics"], [/^chem(?=-|$)/, "chemistry"], [/^z(?=-|$)/, "zoology"], [/^bot(?=-|$)/, "botany"], [/^(g|geog)(?=-|$)/, "geography"], [/^maths?(?=-|$)/, "mathematics"],
  [/^soc(?=-|$)/, "sociology"], [/^evs(?=-|$)/, "environmental-studies"], [/^psy(?=-|$)/, "psychology"], [/^phil(?=-|$)/, "philosophy"], [/^hin(?=-|$)/, "hindi"], [/^comp(?=-|$)/, "computer"], [/^leg-ad-awa(?=-|$)/, "legal-awareness"], [/^life-skills?-and-p-d(?=-|$)/, "life-skills-and-personality-development"]];
const expand = (slug: string) => { for (const [re, to] of ABBR) if (re.test(slug)) return slug.replace(re, to); return slug; };
// which degree a subject belongs to when the paper names no course (SKMU "KK" CBCS papers)
const ARTS = /^(history|economics|english|geography|political science|hindi|sociology|philosophy|psychology|santhali|bengali|urdu|sanskrit|home science|music|anthropology)\b/i;
const SCI = /^(physics|chemistry|zoology|botany|mathematics|geology|computer|statistics|electronics)\b/i;
const tidyName = (x: string) => {
  let t = x.replace(/\s*\((?:s?\d+\/[\d/]+|\d{2,4})\)\s*/gi, " ").replace(/\s+/g, " ").trim(); // "(S341/102/53)", "(301)"
  const pre = t.match(/^((?:AEC|MDC|SEC|VAC|GE|DSE|MJ|MN|CORE)[-\s]?[IVX\d]*)\s*:\s*(.+)$/i); if (pre) t = `${pre[2]} (${pre[1].trim().toUpperCase()})`; // "AEC-I : HINDI" → "HINDI (AEC-I)"
  t = t.replace(/\(Gr\.?\s*([A-Z])\)/i, "(Group $1)");
  if (t === t.toUpperCase()) t = t.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|In|The|For|To)\b/g, (m) => m.toLowerCase()).replace(/\((\w+)\)/g, (_m, w: string) => `(${w.toUpperCase()})`);
  return cleanSubjectName(t.replace(/\b(Mdc|Aec|Sec|Vac|Dse|Ge|Mj|Mn|Core)(-[ivx\d]+)?\b/g, (m) => m.toUpperCase()));
};
export function slugInfo(url: string) {
  let stem = ""; try { stem = decodeURIComponent(new URL(url).pathname.split("/").pop() || "").replace(/\.pdf$/i, "").toLowerCase(); } catch { return null; }
  let year: number | null = null;
  const y = stem.match(/-((?:19|20)\d{2})(?:-\d{2})?$/); if (y) { year = Number(y[1]); stem = stem.slice(0, -y[0].length); }
  const m = stem.match(/^(.*?)-(?:(\d{1,2})-sem|sem-(\d{1,2})|part-(\d))-(.+)$/);
  const pre = m ? m[1] : ""; const sem = m ? Number(m[2] || m[3] || m[4]) : 0;
  const rest = expand((m ? m[5] : stem).replace(/^(\d{1,2}-sem-)+/, ""));
  const first = pre.startsWith("b-ed") ? "bed" : pre.startsWith("b-sc") ? "bsc" : pre.startsWith("b-com") ? "bcom" : pre.split("-")[0];
  const course = COURSES[first] ? first : "";
  const t = rest.split("-").filter(Boolean); const words: string[] = []; let k = 0;
  for (; k < t.length; k++) { const w = t[k]; if (/\d/.test(w) || MARK.test(w) || (w.length <= 4 && !SMALL.test(w) && /^\d{2,}/.test(t[k + 1] || ""))) break; words.push(w); }
  const tail = t.slice(k); let tag = "";
  const SPEC: Record<string, string> = { f: "Finance", m: "Marketing", hr: "HR" };
  for (let j = 0; j < tail.length; j++) {
    const pm = tail[j] === "paper" ? (tail[j + 1] || "").match(/^(\d+)([a-z]*)$/) : null; // "paper-26f" → "Paper 26 (Finance)"
    if (pm) { tag = `Paper ${pm[1]}${pm[2] ? ` (${SPEC[pm[2]] || pm[2].toUpperCase()})` : ""}`; break; }
    if (/^(tc|core|cc|dse|ge|sec|aecc|mj|mn)$/.test(tail[j]) && /^\d+[a-z]?$/.test(tail[j + 1] || "")) { tag = `${tail[j].toUpperCase()}-${tail[j + 1].toUpperCase()}`; break; }
    if (/^[a-z]{2,5}$/.test(tail[j]) && /^\d{3}[a-z]?$/.test(tail[j + 1] || "")) { tag = `${tail[j].toUpperCase()}-${tail[j + 1]}`; break; }
    if (/^[a-z]{2,5}\d{2,4}$/.test(tail[j])) { tag = tail[j].toUpperCase(); break; }
  }
  const trusted = !!m && (words.length >= 2 || (words.length === 1 && words[0].length >= 5)) && words.every((w) => w.length >= 3 || SMALL.test(w));
  const subject = trusted ? words.map((w, i) => (w === "it" && i === words.length - 1 ? "IT" : i && SMALL.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(" ") : "";
  return { course, sem, subject, tag, year };
}
async function nameFromPaper(sb: Db, it: Item, s: Source, g: ReturnType<typeof classify>, content: PaperContent, programs: ProgramRow[], subjects: SubjectRow[]) {
  const info = /(^| · )pages \d+-\d+$/.test(it.entry) ? null : slugInfo(it.url); const meta = content.meta || {}; // a part of a combined PDF: the file name describes the whole bundle
  const generic = !it.link_text || /^(download\b|click|view|pdf\b)/i.test(it.link_text.trim()) || /\b\w+-\w+-\w+-\w+/.test(it.link_text);
  // course: a known code in the file name, else what the paper says
  // Only real degree names count ("Hist", "Core-III", "GE" are not courses); a paper with none goes by its discipline.
  const said0 = tidyName(expand((meta.subject || "").toLowerCase().replace(/\s+/g, "-")).replace(/-/g, " "));
  const disc = (info?.subject || said0).replace(/^(hons?|honours)\s+/i, "");
  const keys = [info?.course || "", meta.course ? courseKey(meta.course) : "", ARTS.test(disc) ? "ba" : SCI.test(disc) ? "bsc" : ""].filter((k) => k && COURSES[k]);
  let p: ProgramRow | undefined;
  // A saved rule for this source ("UX-… → B.Ed") beats every guess, and is never thrown away below.
  const ctx = `${decodeURIComponent(it.url)} ${it.link_text || ""} ${it.row_text || ""}`;
  const ruled = (s.program_rules || []).find((r) => { try { return !!r.program_id && new RegExp(r.match, "i").test(ctx); } catch { return false; } });
  if (ruled) p = programs.find((x) => x.id === ruled.program_id);
  if (!p) for (const k of keys) { p = programs.find((x) => x.body_id === s.body_id && sameCourse(x.name) === sameCourse(COURSES[k])); if (p) break; }
  if (!p && s.auto_create_subjects && keys.length) {
    const { data } = await sb.from("programs").upsert({ body_id: s.body_id, name: COURSES[keys[0]], active: true }, { onConflict: "body_id,name" }).select("id,body_id,name").single();
    if (data) { p = data as ProgramRow; programs.push(p); }
  }
  if (p && (!g.program_id || generic || ruled)) { if (g.program_id !== p.id) g.subject_id = null; g.program_id = p.id; }
  else if (!p && generic && !s.default_program_id) { g.program_id = null; g.subject_id = null; } // a course guessed from link text alone is not trusted
  // subject: the file name when it spells it out, else the paper header; plus the paper code (TC-203, CORE-14…)
  const said = tidyName((meta.subject || "").replace(/\s*\(?\b[A-Z]{1,5}\s*[-–]?\s*\d{2,4}\)?\s*$/, "").trim());
  const short = /^[a-z.\s]{1,6}$/i.test(said) && said0.length > said.length; // "Hist", "Eco" → History, Economics
  // the paper's own wording wins unless it is abbreviated ("Teach. of Phy. Sc.") or shorter than the file name's
  let name = tidyName(said && !short && !/[a-z]\.\s/i.test(said + " ") && said.length >= (info?.subject || "").length ? said : info?.subject || (short ? said0 : said));
  // B.Ed: the standard course title, with no paper code tacked on ("(UX(1))") — one subject per course
  const bed = p && courseKey(p.name) === "bed" ? bedCourse(`${it.link_text || ""} ${decodeURIComponent(it.url)} ${meta.subject || ""} ${meta.course || ""}`) : null;
  if (bed) name = bed;
  if (name && /^(hons?|honours)\s+/i.test(name)) name = `${name.replace(/^(hons?|honours)\s+/i, "")} (Honours)`; // "Hons Mathematics"
  const tag = bed ? "" : info?.tag || (meta.paperCode || "").replace(/\s+/g, "").toUpperCase();
  if (!name && /^Paper /.test(tag)) name = tag;
  else if (name && tag && !name.toUpperCase().includes(tag.toUpperCase())) name = `${name} (${tag})`;
  if (name && (generic || !g.subject_id)) {
    g.subject_id = null; g.subject_name = name.slice(0, 120);
    if (g.program_id) { for (const x of subjects.filter((y) => y.program_id === g.program_id)) { if (norm(x.name) === norm(name)) { g.subject_id = x.id; g.subject_name = null; break; } } }
  } else if (!name && generic) { g.subject_id = null; g.subject_name = null; } // no real name anywhere: let the admin name it
  // year and semester
  if (!g.year) g.year = info?.year || (meta.year && meta.year >= 1990 && meta.year <= new Date().getFullYear() ? meta.year : null);
  const semRaw = info?.sem ? String(info.sem) : (meta.semester || "").toLowerCase().replace(/sem(ester)?|[^ivx\d]/g, "");
  const sem = /^\d+$/.test(semRaw) ? Number(semRaw) : ROMAN[semRaw];
  if (sem && (!g.variant || g.variant === "Main exam")) g.variant = `Semester ${sem}`;
  const miss: string[] = [];
  if (!g.program_id) miss.push("class/course not recognised");
  if (!g.year) miss.push("year not found");
  if (!g.subject_id && !(s.auto_create_subjects && g.subject_name)) miss.push("subject not recognised");
  g.confident = !miss.length; g.reason = miss.join(", ");
}

// "Test" from the admin panel: read a source's pages (saved or not) and show what would be recorded and how each paper
// would be filed. Nothing is written. With download=true the first paper is also fetched to prove it can be downloaded.
export async function testSource(sb: Db, s: Source, opts: { budgetMs?: number; download?: boolean } = {}) {
  const deadline = Date.now() + (opts.budgetMs ?? 40_000);
  const out: { pages: string[]; links: Array<Link & { program: string | null; subject: string | null; new_subject: boolean; year: number | null; variant: string; confident: boolean; reason: string }>; note: string; download?: string } = { pages: [], links: [], note: "" };
  let links: Link[] = [];
  if (s.adapter) {
    const reader = ADAPTERS[s.adapter]; if (!reader) throw new Error(`unknown site reader "${s.adapter}"`);
    const r = await reader({ ...s, adapter_state: s.adapter_state || null }, deadline - 8000); links = r.links; out.note = r.note;
  } else {
    const queue = [s.url]; const visited = new Set<string>(); const seen = new Set<string>();
    while (queue.length && visited.size < s.max_pages && Date.now() < deadline - 8000) {
      const page = queue.shift()!; if (visited.has(page)) continue; visited.add(page);
      const r = await listPage(page, s);
      for (const p of r.pages) if (!visited.has(p)) queue.push(p);
      for (const l of r.links) if (!seen.has(l.url)) { seen.add(l.url); links.push(l); }
    }
    out.pages = [...visited]; out.note = `Read ${visited.size} page(s), ${links.length} paper link(s)`;
  }
  const { programs, subjects } = await loadCatalog(sb, [s.body_id]);
  for (const l of links) {
    const g = classify(l, "", s, programs, subjects);
    out.links.push({ ...l, program: programs.find((p) => p.id === g.program_id)?.name || null, subject: subjects.find((x) => x.id === g.subject_id)?.name || g.subject_name, new_subject: !g.subject_id, year: g.year, variant: g.variant, confident: g.confident, reason: g.reason });
  }
  if (opts.download && links[0] && Date.now() < deadline - 3000) {
    try { const b = await getBinary(links[0].url, MAX_PDF, { skipRobots: !!s.ignore_robots }); out.download = `${links[0].url}: ${Math.round(b.length / 1024)} KB, ${looksLikePdf(b) ? "PDF ✓" : "not a PDF"}`; }
    catch (e) { out.download = `${links[0].url}: ${(e as Error).message}`; }
  }
  return out;
}

// A part of a combined PDF: what its own header says (course, semester, year) fills in what the link could not.
// A paper's own header (and, for files from a ZIP, the folder it was in) say what it is better than any file name:
//  course  — the folder ("2020 NOV-DEC/B.Com Hons.zip/…" → B.Com (Hons.)), else what the header prints
//  subject — the header's subject title, without unique paper codes ("Financial Management — 22411503" → Financial Management)
//  semester, year — from the header
// A missing course is created under the board / university when the source may create subjects.
const progKey = (x: string) => { // word order doesn't matter for "Hons": "B.A. (Hons.) Economics" = "BA Economics Hons"
  const t = x.toLowerCase().replace(/\(h\)/g, " hons ").replace(/\bhonours\b|\bhons\b/g, " hons ").replace(/\bprogramme\b|\bprogram\b|\bprog\b/g, "prog");
  return t.replace(/\bhons\b/g, "").replace(/[^a-z]/g, "") + (/\bhons\b/.test(t) ? "+hons" : "");
};
const SESSIONISH = /^(\d{4}|.*\b(19|20)\d{2}\b.*|.*\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b.*|papers?|question.?papers?|combined?|all)$/i;
// folders that say nothing about the course: Google Drive / phone download names, "New folder", hashes
const JUNKDIR = /^(drive-download\b.*|new folder.*|downloads?|untitled.*|archive|files?|documents?|scans?|whatsapp.*|[0-9a-f-]{8,}|\d+)$/i;
// paper groups shared by many courses (Delhi University style): filed as their own group, named in full
const GROUPS: [RegExp, string][] = [
  [/^(ge|generic electives?)( papers?)?$/i, "Generic Electives (GE)"],
  [/^(sec|skill enhancement( courses?)?)( papers?)?$/i, "Skill Enhancement Courses (SEC)"],
  [/^(dse|discipline specific electives?)( papers?)?$/i, "Discipline Specific Electives (DSE)"],
  [/^(evs|aecc|evs aecc|environmental studies|ability enhancement( courses?)?)( papers?)?$/i, "Environmental Studies (AECC)"],
  [/^(vac|value added courses?)( papers?)?$/i, "Value Addition Courses (VAC)"],
];
export function folderCourse(entry: string): string {
  const parts = entry.replace(/ · pages \d+-\d+$/, "").split("/").slice(0, -1).map((x) => x.replace(/\.zip$/i, "").replace(/[_]+/g, " ").trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) if (!SESSIONISH.test(parts[i]) && !JUNKDIR.test(parts[i])) return GROUPS.find(([r]) => r.test(parts[i]))?.[1] || parts[i];
  return "";
}
const tidyCourse = (x: string) => GROUPS.some(([, n]) => n === x) ? x : x.replace(/\s+/g, " ").trim().replace(/^BA\b\.?/i, "B.A.").replace(/^BSc\b\.?/i, "B.Sc.").replace(/^MA\b\.?/i, "M.A.").replace(/^MSc\b\.?/i, "M.Sc.")
  .replace(/\bB\.?\s?Com\b\.?/i, "B.Com").replace(/\(?\bhons?\b\.?\)?|\(?\bhonours\b\)?|\(H\)/i, "(Hons.)").replace(/^(B\.A\.|B\.Sc\.|M\.A\.|M\.Sc\.)\s+(.+?)\s+\(Hons\.\)$/, "$1 (Hons.) $2")
  .replace(/\s*[—–-]+\s*(cbcs|locf|nep|fyup|ugcf)\b.*$/i, "").replace(/\s+/g, " ").trim().slice(0, 80);
export const headSubject = (x: string) => tidyLabel(x.replace(/\s*[—–-]\s*\d{5,}\w*\s*$/, "").replace(/\b\d{6,}\w*\b/g, "").replace(/[_]+(nc|locf)\b/gi, " ($1)").replace(/\s+/g, " ").trim()).slice(0, 120);
/** An exam's name from a listing's heading: dates, years, advertisement numbers and session marks taken out. */
export function examName(h: string) {
  return h.replace(/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/g, " ").replace(/\b(to|and|&)\s*(?=\s|$)/gi, " ").replace(/\b\d{1,4}\s*\/\s*(19|20)\d{2}\b/g, " ")
    .replace(/\b(19|20)\d{2}(\s*-\s*\d{2,4})?\b/g, " ").replace(/\b(FN|AN|Forenoon|Afternoon)\b/gi, " ").replace(/\badvt\.?\s*no\.?/gi, " ")
    .replace(/[\s,;:–-]+$/g, "").replace(/^[\s,;:–\-\d.]+/g, "").replace(/\s{2,}/g, " ").trim().slice(0, 120);
}
async function applyHint(sb: Db, g: ReturnType<typeof classify>, h: Head, s: Source, programs: ProgramRow[], subjects: SubjectRow[], entry: string) {
  if (h.subject_only) { // only the name: "BAHI-302" + header "History of Uttarakhand" → "BAHI-302 History of Uttarakhand"
    const title = headSubject(h.subject || ""); if (title.length < 3 || g.subject_id) return;
    const code = (g.subject_name || "").replace(/^\[|\]$/g, "").trim(); const name = /^\d{6,}$/.test(code) || !code ? title : `${code} ${title}`;
    const same = g.program_id ? subjects.find((x) => x.program_id === g.program_id && norm(x.name) === norm(name)) : undefined;
    g.subject_id = same?.id || null; g.subject_name = same ? null : name;
    if (!g.year && h.year && h.year >= (s.min_year || 1990) && h.year <= new Date().getFullYear()) g.year = h.year;
    const miss: string[] = []; if (!g.program_id) miss.push("class/course not recognised"); if (!g.year) miss.push("year not found");
    g.confident = !miss.length; g.reason = miss.join(", "); return;
  }
  const semRaw = String(h.semester || "").toLowerCase().replace(/sem(ester)?|[^ivx\d]/g, "");
  const sem = /^\d+$/.test(semRaw) ? Number(semRaw) : ROMAN[semRaw];
  if (sem && (!g.variant || g.variant === (s.default_variant || "Main exam") || /^Main exam · /.test(g.variant))) g.variant = `Semester ${sem}`;
  // a session the source names ("April exam · Affiliated colleges") keeps its name and gains the semester
  else if (sem && !/semester/i.test(g.variant)) g.variant = `${g.variant} · Semester ${sem}`;
  if ((!g.year || (rtu(s) && Math.abs((h.year || 0) - g.year) < 2)) && h.year && h.year >= (s.min_year || 1990) && h.year <= new Date().getFullYear()) g.year = h.year;
  // the code printed on the paper tells "Major I" and "Major II" papers of one subject and exam apart
  if (h.exam_code) g.variant = `${g.variant} · ${h.exam_code}`;
  // course
  // the folder names the course; the paper's own header may say more ("BA Economics" folder, header "B.A. (H) Economics")
  const named = folderCourse(entry), folder = GROUPS.some(([, n]) => n === named) || isCourse(named) ? named : "", head = h.course || ""; // a folder called "PYQs" is no course
  const bare = (x: string) => progKey(x).replace("+hons", "");
  const want = folder && head && !progKey(folder).endsWith("+hons") && /\bhons?\b|honours|\(h\)/i.test(head) && bare(folder) === bare(head) ? `${folder} (Hons.)` : folder || head;
  // a course the source's own rules already gave (from the file's address) stays: the header may name several courses
  const ruled = !!g.program_id && (s.program_rules as Rule[]).some((r) => r.program_id === g.program_id);
  if (want && !s.default_program_id && !ruled) {
    const group = GROUPS.some(([, n]) => n === want); // Delhi's shared electives are filed as their own group
    const p = programs.find((x) => x.body_id === s.body_id && x.name === want) || (group ? { make: want } : pickCourse(want, programs.filter((x) => x.body_id === s.body_id), h.subject || ""));
    if (p && "id" in p) g.program_id = p.id; else if (p && s.auto_create_subjects) { g.program_id = null; g.program_name = tidyCourse(p.make); }
  }
  // subject: the header's title decides (file names inside these bundles are codes like "BCH-VI-GSTCL")
  const read = h.subject ? headSubject(h.subject) : "", names = cfgOf(s)?.names;
  const name = names ? snapName(read, names) || "" : (rtu(s) && ruleSubject(s, read, g.program_id)) || read; // misread names are mended
  if (name.length >= 3) {
    const same = g.program_id ? subjects.find((x) => x.program_id === g.program_id && norm(x.name) === norm(name)) : undefined;
    g.subject_id = same?.id || null; g.subject_name = same ? null : name;
  } else { g.subject_id = null; g.subject_name = null; } // no readable title: a person names it in the Inbox
  const miss: string[] = [];
  if (!g.program_id && !g.program_name) miss.push("class/course not recognised");
  if (!g.year) miss.push("year not found");
  if (!g.subject_id && !(s.auto_create_subjects && g.subject_name)) miss.push("subject not recognised");
  if (h.short) miss.push(`a page may be missing: its header says ${h.pages}`);
  g.confident = !miss.length; g.reason = miss.join(", ");
}

// Exam sessions: "Nov-Dec", "NOV–DEC 2020", "May/June", "Winter", "Supplementary". Only clear wording counts: two months
// together, or one month right next to "exam"/"session"/"term" — a stray date ("updated 12 Dec") is not a session.
const MON: Record<string, string> = { jan: "Jan", feb: "Feb", mar: "Mar", apr: "Apr", may: "May", jun: "June", jul: "July", aug: "Aug", sep: "Sept", oct: "Oct", nov: "Nov", dec: "Dec" };
const M = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const safeDecode = (u: string) => { try { return decodeURIComponent(u); } catch { return u; } };
export function sessionOf(texts: Array<string | null | undefined>): string {
  for (const raw of texts) {
    const t = ` ${String(raw || "").replace(/[_+]/g, " ")} `;
    const two = new RegExp(`(?<![a-z])${M}\\.?\\s*(?:[-–—/&,]|to|and)\\s*${M}(?![a-z])`, "i").exec(t);
    if (two) { const a = MON[two[1].slice(0, 3).toLowerCase()], b = MON[two[2].slice(0, 3).toLowerCase()]; if (a && b && a !== b) return `${a}–${b}`; }
    const one = new RegExp(`(?:(?<![a-z])${M}(?![a-z])[^a-z0-9]{0,3}(?:(?:19|20)\\d{2}[^a-z0-9]{0,3})?(?:exam|examination|session|term)\\b|\\b(?:exam|examination|session|term)[^a-z0-9]{0,3}(?:of\\s+)?${M}(?![a-z]))`, "i").exec(t);
    if (one) { const k = (one[1] || one[2] || "").slice(0, 3).toLowerCase(); if (MON[k]) return MON[k]; }
    const w = /\b(winter|summer|supplementary|special|back\s*paper)\s*(exam|examination|session|term)?\b/i.exec(t);
    if (w && /exam|session|term|supplementary|back/i.test(w[0])) return w[1].replace(/\s+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  }
  return "";
}
function withSession(g: ReturnType<typeof classify>, session: string) {
  if (!session || g.variant.toLowerCase().includes(session.toLowerCase())) return;
  g.variant = !g.variant || g.variant === "Main exam" ? `${session} exam` : `${g.variant} · ${session}`;
}
