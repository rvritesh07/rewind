import type { SupabaseClient } from "@supabase/supabase-js";
import { extractLinks } from "./extract";
import { classify } from "./classify";
import { fileOne, loadCatalog, type Item, type RunSummary } from "./run";
import type { Link, Source } from "./types";
import { r2Head, r2Signed } from "../r2";
import { splitIfBundle } from "./bundle";
import { storedPdf } from "../aiServer";

// "Through my browser": for official sites that refuse our server (UPSC answers it with 403) but whose robots.txt allows
// crawling. The signed-in admin's own browser reads the pages and downloads the PDFs at a polite pace; the server does
// everything else exactly as in a normal run: picks out the paper links with the source's settings, files each paper with
// its rules (or sends it to the Inbox), and refuses anything that is not a PDF in our storage.

const PDF_HEAD = 1024;
const relayPath = (p: string) => /^r2\/auto\/relay\/[a-z0-9/_\-.]+\.pdf$/i.test(p);

async function sourceById(sb: SupabaseClient, id: string): Promise<Source> {
  const { data, error } = await sb.from("crawl_sources").select("*").eq("id", id).single();
  if (error || !data) throw new Error(error?.message || "source not found");
  const s = data as Source;
  if (s.mode === "rebuild") throw new Error("browser runs are for official sources only");
  return s;
}

// 1) Pages read by the browser → paper links recorded (new ones only), and the next listing pages to read.
export async function relayPages(sb: SupabaseClient, sourceId: string, pages: Array<{ url: string; html: string }>) {
  const s = await sourceById(sb, sourceId);
  const base = new URL(s.url);
  let found = 0, links = 0; const follow = new Set<string>();
  for (const p of pages.slice(0, 5)) {
    let u: URL; try { u = new URL(p.url); } catch { continue; }
    if (u.host !== base.host) continue; // only the source's own site
    const r = extractLinks(String(p.html || ""), u.toString(), s);
    links += r.links.length;
    for (const f of r.pages) follow.add(f);
    for (let i = 0; i < r.links.length; i += 300) {
      const rows = r.links.slice(i, i + 300).map((l) => ({ source_id: s.id, url: l.url, entry: "", link_text: l.link_text, row_text: l.row_text, heading: l.heading }));
      const { data, error } = await sb.from("crawl_items").upsert(rows, { onConflict: "url,entry", ignoreDuplicates: true }).select("id");
      if (error) throw new Error(error.message); found += data?.length || 0;
    }
  }
  await sb.from("crawl_sources").update({ last_run_at: new Date().toISOString(), last_status: `Browser run: read ${pages.length} page(s), ${links} paper link(s), ${found} new` }).eq("id", s.id);
  return { links, found, follow: [...follow] };
}

// 2) The papers still to bring in. match (optional): only those whose name / row / heading matches, e.g. one exam first.
export async function relayPending(sb: SupabaseClient, sourceId: string, opts: { match?: string; limit?: number } = {}) {
  // read every waiting link in pages of 1000 (the database hands back at most 1000 rows per request)
  const data: Array<{ id: string; url: string; link_text: string | null; row_text: string | null; heading: string | null }> = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data: page, error } = await sb.from("crawl_items").select("id,url,link_text,row_text,heading").eq("source_id", sourceId).eq("status", "new").eq("entry", "").order("created_at").order("id").range(from, from + 999);
    if (error) throw new Error(error.message); data.push(...(page || [])); if (!page || page.length < 1000) break;
  }
  let re: RegExp | null = null; if (opts.match) { try { re = new RegExp(opts.match, "i"); } catch { throw new Error("bad match pattern"); } }
  const items = data.filter((i) => !re || re.test(`${decodeURIComponent(i.url)} ${i.link_text || ""} ${i.row_text || ""} ${i.heading || ""}`));
  return { total: items.length, items: items.slice(0, opts.limit ?? 50).map((i) => ({ id: i.id, url: i.url, name: (i.link_text || i.row_text || "").slice(0, 120) })) };
}

// 3) One paper the browser has put in storage → checked and filed with the source's rules.
export async function relayFile(sb: SupabaseClient, b: { itemId: string; path: string }) {
  if (!relayPath(b.path)) throw new Error("file is not in the browser-run folder");
  const { data: raw, error } = await sb.from("crawl_items").select("id,source_id,url,entry,link_text,row_text,heading,reason,status").eq("id", b.itemId).single();
  if (error || !raw) throw new Error(error?.message || "paper link not found");
  if (raw.status !== "new") return { status: raw.status, note: "already handled" };
  const s = await sourceById(sb, raw.source_id);
  // the stored file must really be there, be a PDF, and fit the size limit
  const size = await r2Head(b.path); if (!size) throw new Error("the file is not in storage");
  if (size > 80 * 1024 * 1024) throw new Error("file too large");
  const head = new Uint8Array(await (await fetch(await r2Signed(b.path, { expires: 120 }), { headers: { range: `bytes=0-${PDF_HEAD - 1}` }, cache: "no-store" })).arrayBuffer());
  let pdf = false; for (let i = 0; i + 4 < head.length; i++) if (head[i] === 0x25 && head[i + 1] === 0x50 && head[i + 2] === 0x44 && head[i + 3] === 0x46) { pdf = true; break; }
  if (!pdf) {
    await sb.from("crawl_items").update({ status: "skipped", reason: "Not a PDF (browser run)", updated_at: new Date().toISOString() }).eq("id", raw.id);
    return { status: "skipped", note: "not a PDF" };
  }
  const { programs, subjects } = await loadCatalog(sb, [s.body_id]);
  const { data: bodyRow } = await sb.from("bodies").select("name,short_name").eq("id", s.body_id).single();
  const it = raw as unknown as Item;
  const link: Link = { url: it.url, link_text: it.link_text || "", row_text: it.row_text || "", heading: it.heading || "" };
  const sum: RunSummary = { discovered: 0, published: 0, review: 0, skipped: 0, errors: 0, remaining: 0, notes: [] };
  const logs: string[] = [];
  // many papers in one file: cut into single papers (filed by the next crawler runs) instead of one Inbox entry
  if (size <= 60 * 1024 * 1024) {
    const split = await splitIfBundle(sb, { ...it, suggested: null }, s, await storedPdf(b.path), bodyRow?.short_name || bodyRow?.name || "body", Date.now() + 35_000, (m) => logs.push(m), b.path);
    if (split) return { status: "split", note: logs.join("; ") || "combined PDF: split into separate papers" };
  }
  await fileOne(sb, it, link, s, programs, subjects, bodyRow?.short_name || bodyRow?.name || "body", new Uint8Array(0), false, sum, (m) => logs.push(m), { path: b.path, size });
  const { data: after } = await sb.from("crawl_items").select("status,reason,suggested").eq("id", raw.id).single();
  return { status: after?.status, reason: after?.reason || null, note: logs.join("; "), suggested: after?.suggested };
}

// Dry run over the links recorded but not yet brought in: how the source's rules would file them. Nothing is changed.
export async function relayPreview(sb: SupabaseClient, sourceId: string, opts: { match?: string } = {}) {
  const s = await sourceById(sb, sourceId);
  const { programs, subjects } = await loadCatalog(sb, [s.body_id]);
  const rows: Array<{ url: string; link_text: string | null; row_text: string | null; heading: string | null }> = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("crawl_items").select("url,link_text,row_text,heading").eq("source_id", sourceId).eq("status", "new").order("id").range(from, from + 999);
    if (error) throw new Error(error.message); rows.push(...(data || [])); if (!data || data.length < 1000) break;
  }
  let re: RegExp | null = null; if (opts.match) re = new RegExp(opts.match, "i");
  const progName = new Map(programs.map((p) => [p.id, p.name])); const subjName = new Map(subjects.map((x) => [x.id, x.name]));
  const filed: Record<string, Record<string, number[]>> = {}; const held = new Map<string, number>(); const dup = new Map<string, number>(); const seen = new Set<string>();
  let ok = 0, review = 0;
  for (const r of rows) {
    const link: Link = { url: r.url, link_text: r.link_text || "", row_text: r.row_text || "", heading: r.heading || "" };
    if (re && !re.test(`${decodeURIComponent(r.url)} ${link.link_text} ${link.row_text} ${link.heading}`)) continue;
    const g = classify(link, "", s, programs.filter((p) => p.body_id === s.body_id), subjects);
    if (!g.confident) { review++; const k = `${g.reason} | ${progName.get(g.program_id || "") || "?"} | ${g.subject_name || "?"} | ${link.heading.slice(0, 70)}`; held.set(k, (held.get(k) || 0) + 1); continue; }
    ok++;
    const pn = progName.get(g.program_id!) || "?"; const sn = subjName.get(g.subject_id || "") || g.subject_name || "?";
    const key = `${g.subject_id || sn}|${g.year}|${g.variant}|${g.language || s.default_language}`;
    if (seen.has(key)) { const k = `${pn} | ${sn} | ${g.year} | ${g.variant}`; dup.set(k, (dup.get(k) || 0) + 1); } seen.add(key);
    ((filed[pn] = filed[pn] || {})[`${sn}${g.variant !== s.default_variant ? ` · ${g.variant}` : ""}`] = filed[pn][`${sn}${g.variant !== s.default_variant ? ` · ${g.variant}` : ""}`] || []).push(g.year || 0);
  }
  const top = (m: Map<string, number>, n: number) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v}× ${k}`);
  return { total: rows.length, ok, review, held: top(held, 80), duplicates: top(dup, 40), filed: Object.fromEntries(Object.entries(filed).map(([p, o]) => [p, Object.fromEntries(Object.entries(o).map(([k, ys]) => [k, `${ys.length}: ${Math.min(...ys)}–${Math.max(...ys)}`]))])) };
}
