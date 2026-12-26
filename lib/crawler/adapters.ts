import * as cheerio from "cheerio";
import { getText, postForm } from "./fetcher";
import type { Link, Source } from "./types";

// Site readers for official pages whose paper list is behind a form instead of plain links.
export type Discovered = { links: Link[]; state: Record<string, unknown>; note: string };
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// JPSC "Previous Exam Question Paper(s)" (https://www.jpsc.gov.in/sam_question_paper.php):
// choose an exam → the page lists its papers (each option's value is the PDF's file name) → posting exam + paper redirects
// to the file's fixed address "/previous year qp/<exam folder>/<file>". One redirect per exam tells us the folder; the
// other papers of that exam sit in the same folder. Nothing is downloaded here.
// The site refuses requests that come too fast (it answers with the form page instead of the PDF), so requests are spaced
// out and a run stops at the first refusal; the next run carries on. Each run reads the three newest exams plus the next
// ones in turn (state.next); folders already found are remembered (state.folders).
type JpscState = { next: number; folders: Record<string, string>; empty: Record<string, number> };
export async function jpscDiscover(s: Source, until: number, log: (m: string) => void = () => {}): Promise<Discovered> {
  const opt = { skipRobots: !!s.ignore_robots };
  const prev = (s.adapter_state || {}) as Partial<JpscState>;
  const state: JpscState = { next: prev.next || 0, folders: { ...(prev.folders || {}) }, empty: { ...(prev.empty || {}) } };
  const keepRe = s.include_pattern ? new RegExp(s.include_pattern, "i") : null;
  const skipRe = s.exclude_pattern ? new RegExp(s.exclude_pattern, "i") : null;
  const post = async (fields: Record<string, string>) => { await sleep(800); return postForm(s.url, fields, opt); }; // + the 2 s host gap
  const $ = cheerio.load(await getText(s.url, opt));
  const exams = $("select[name=exam_name] option").toArray().map((o) => ({ v: ($(o).attr("value") || "").trim(), name: clean($(o).text()) }))
    .filter((e) => /^\d+$/.test(e.v) && (!keepRe || keepRe.test(e.name)));
  if (!exams.length) return { links: [], state, note: "JPSC: no exams in the list (page changed?)" };
  if (state.next >= exams.length) state.next = 0;
  const order = [...new Set([0, 1, 2].filter((i) => i < exams.length).concat(Array.from({ length: exams.length }, (_, k) => (state.next + k) % exams.length)))];
  // once every exam's folder is known, a run only re-reads the newest exams and a few others in turn (≈15 s), leaving the
  // rest of the run for downloading
  if (exams.every((e) => state.folders[e.name])) until = Math.min(until, Date.now() + 15_000);
  const links: Link[] = []; let done = 0; let stopped = "";
  for (const i of order) {
    if (Date.now() > until - 5000) break;
    const ex = exams[i];
    const page = cheerio.load(await (await post({ exam_name: ex.v })).text());
    const files = page("select[name=subject] option").toArray().map((o) => ({ v: (page(o).attr("value") || "").trim(), name: clean(page(o).text()) })).filter((p) => /\.pdf$/i.test(p.v));
    if (!files.length) {
      // a refusal looks the same as an empty exam: try again on later runs, give up on this exam after 3 empty answers
      state.empty[ex.name] = (state.empty[ex.name] || 0) + 1;
      if (state.empty[ex.name] < 3) { stopped = `no papers listed for "${ex.name}" (site busy?)`; break; }
      if (i === state.next) state.next = (state.next + 1) % exams.length;
      continue;
    }
    delete state.empty[ex.name];
    let folder = state.folders[ex.name];
    if (!folder) {
      if (Date.now() > until - 5000) break;
      const r = await post({ exam_name: ex.v, subject: files[0].v, submit: "Click Here To Download" });
      const ct = r.headers.get("content-type") || ""; const final = new URL(r.url);
      await r.body?.cancel().catch(() => {});
      const name = decodeURIComponent(final.pathname.split("/").pop() || "");
      if (!/pdf/i.test(ct) || name !== files[0].v) { stopped = `"${ex.name}" did not open its PDF (site busy?)`; break; }
      folder = final.pathname.slice(0, final.pathname.lastIndexOf("/") + 1); state.folders[ex.name] = folder;
    }
    for (const f of files) {
      const url = new URL(folder + encodeURIComponent(f.v).replace(/%2F/gi, "/"), s.url).toString();
      if (skipRe && skipRe.test(`${url} ${f.v} ${f.name}`)) continue;
      // the file name is the paper's full name ("Agricultural Engg. Paper-I.pdf"); the list text is often cut short
      links.push({ url, link_text: f.v.replace(/\.pdf$/i, ""), row_text: `${f.name} · ${ex.name}`, heading: ex.name });
    }
    done++;
    if (i === state.next) state.next = (state.next + 1) % exams.length;
  }
  log(`JPSC: ${done} exam(s) read${stopped ? `; stopped: ${stopped}` : ""}`);
  return { links, state, note: `JPSC: read ${done} of ${exams.length} exam(s), ${Object.keys(state.folders).length} known${stopped ? `; paused — ${stopped}` : ""}` };
}

// BPSC "Question Booklets" (https://bpsc.bihar.gov.in/question-booklets/): a tree of drop-downs (exam family → exam →
// paper group) filled in by the site's own WordPress calls: admin-ajax.php "get_children" (sub-items) and
// "get_question_booklets_pdfs" (the PDFs of an item: address + paper name). The page carries the call's key (nonce).
// include_pattern is tested on the item path ("Combined Competitive Examinations (CCE) > 70th … > …"), so only the exam
// families that are set up are opened. A walk that does not finish in one run carries on in the next (state.queue);
// after a full walk the tree is read again only every few days (state.walkedAt), leaving runs free for downloading.
type BpscNode = { id: string; title: string; c: boolean; p: boolean; path: string[] };
type BpscState = { queue: BpscNode[]; walkedAt: number | null };
const BPSC_REWALK_DAYS = 3;
export async function bpscDiscover(s: Source, until: number, log: (m: string) => void = () => {}): Promise<Discovered> {
  const opt = { skipRobots: !!s.ignore_robots };
  const prev = (s.adapter_state || {}) as Partial<BpscState>;
  const state: BpscState = { queue: Array.isArray(prev.queue) ? prev.queue : [], walkedAt: prev.walkedAt || null };
  const keepRe = s.include_pattern ? new RegExp(s.include_pattern, "i") : null;
  const skipRe = s.exclude_pattern ? new RegExp(s.exclude_pattern, "i") : null;
  if (!state.queue.length && state.walkedAt && Date.now() - state.walkedAt < BPSC_REWALK_DAYS * 86400_000) {
    const d = Math.floor((Date.now() - state.walkedAt) / 86400_000);
    return { links: [], state, note: `BPSC: list read ${d ? `${d} day(s)` : "today"}; read again after ${BPSC_REWALK_DAYS} days` };
  }
  const html = await getText(s.url, opt);
  const pm = /question_booklets_params\s*=\s*(\{[^;]*\})/.exec(html);
  let params: { ajax_url?: string; nonce?: string } = {};
  try { params = pm ? JSON.parse(pm[1]) : {}; } catch { /* handled below */ }
  if (!params.ajax_url || !params.nonce) return { links: [], state, note: "BPSC: the page's list settings were not found (page changed?)" };
  const ajax = new URL(params.ajax_url, s.url).toString();
  const call = async (fields: Record<string, string>) => {
    const r = await postForm(ajax, { ...fields, nonce: params.nonce! }, opt);
    const t = await r.text(); let j: { success?: boolean; data?: Record<string, unknown> };
    try { j = JSON.parse(t); } catch { throw new Error(`BPSC list call answered with a web page instead of data (${t.slice(0, 80)})`); }
    if (!j.success || !j.data) throw new Error(`BPSC list call refused: ${t.slice(0, 120)}`);
    return j.data;
  };
  const yes = (v: unknown) => v === true || v === 1 || v === "1" || v === "true";
  if (!state.queue.length) {
    const $ = cheerio.load(html);
    state.queue = $(".question-booklets-dropdown").first().find("option").toArray()
      .map((o) => ({ id: ($(o).attr("value") || "").trim(), title: clean($(o).text()), c: yes($(o).attr("data-has-children")), p: yes($(o).attr("data-has-pdfs")), path: [] as string[] }))
      .filter((n) => /^\d+$/.test(n.id) && (!keepRe || keepRe.test(n.title)));
    if (!state.queue.length) return { links: [], state, note: "BPSC: no exams in the list (page changed?)" };
  }
  const links: Link[] = []; let calls = 0; let stopped = "";
  try {
    while (state.queue.length) {
      if (Date.now() > until - 4000) break;
      const n = state.queue[0]; const path = [...n.path, n.title]; const heading = path.join(" > ");
      if (n.p) {
        const d = await call({ action: "get_question_booklets_pdfs", item_id: n.id }); calls++;
        for (const f of (Array.isArray(d.pdfs) ? d.pdfs : []) as Array<{ file_url?: string; title?: string }>) {
          if (!f.file_url) continue;
          let url: string; try { url = new URL(f.file_url, s.url).toString(); } catch { continue; }
          const name = clean(f.title || "");
          if (skipRe && skipRe.test(`${decodeURIComponent(url)} ${name} ${heading}`)) continue;
          links.push({ url, link_text: name, row_text: `${name} · ${heading}`.slice(0, 300), heading: heading.slice(0, 300) });
        }
        n.p = false; // done; children (if any) next
        if (Date.now() > until - 4000) break;
      }
      let kids: BpscNode[] = [];
      if (n.c) {
        const d = await call({ action: "get_children", parent_id: n.id }); calls++;
        kids = ((Array.isArray(d.children) ? d.children : []) as Array<{ id?: unknown; title?: string; has_children?: unknown; has_pdfs?: unknown }>)
          .map((k) => ({ id: String(k.id ?? ""), title: clean(k.title || ""), c: yes(k.has_children), p: yes(k.has_pdfs), path }))
          .filter((k) => /^\d+$/.test(k.id));
      }
      state.queue.splice(0, 1, ...kids); // depth first: an exam family is finished before the next starts
    }
  } catch (e) { stopped = (e as Error).message; }
  if (!state.queue.length && !stopped) state.walkedAt = Date.now();
  log(`BPSC: ${calls} list call(s), ${links.length} paper(s)${stopped ? `; stopped: ${stopped}` : ""}`);
  const left = state.queue.length ? `; ${state.queue.length} item(s) left for the next run` : "; whole list read";
  return { links, state, note: `BPSC: ${links.length} paper(s) listed${stopped ? `; paused — ${stopped}` : left}` };
}


// "tree": a folder browser (a page per folder, or folders loaded by the site's own call) whose depth is too much to read in
// one run. The walk carries on from where it stopped (state.queue) and is done again every few days to catch new papers.
// Folders: links matching follow_pattern, and — when adapter_state.cfg.attr is set — elements carrying that attribute
// (e.g. data-path), opened at cfg.url with "{v}" replaced by the attribute. Files: links matching link_pattern.
// Each paper's heading is the folder trail ("2025 > MARCH APRIL 2025 > ARTS > B.A > SEM-4"), so course, year and session
// rules can read it. Folders for years before min_year are not opened.
type TreeNode = { url: string; trail: string[] };
type TreeState = { cfg?: { attr?: string; url?: string; rewalkDays?: number }; queue: TreeNode[]; seen: string[]; walkedAt: number | null };
export async function treeDiscover(s: Source, until: number, log: (m: string) => void = () => {}): Promise<Discovered> {
  const opt = { skipRobots: !!s.ignore_robots };
  const prev = (s.adapter_state || {}) as Partial<TreeState>;
  const cfg = prev.cfg || {};
  const state: TreeState = { cfg, queue: Array.isArray(prev.queue) ? prev.queue : [], seen: Array.isArray(prev.seen) ? prev.seen : [], walkedAt: prev.walkedAt || null };
  const rewalk = (cfg.rewalkDays ?? 7) * 86400_000;
  if (!state.queue.length) {
    if (state.walkedAt && Date.now() - state.walkedAt < rewalk) return { links: [], state, note: `Folders read ${Math.floor((Date.now() - state.walkedAt) / 86400_000)} day(s) ago; read again after ${cfg.rewalkDays ?? 7}` };
    state.queue = [{ url: s.url, trail: [] }]; state.seen = [];
  }
  const linkRe = new RegExp(s.link_pattern, "i"); const followRe = s.follow_pattern ? new RegExp(s.follow_pattern, "i") : null;
  const skipRe = s.exclude_pattern ? new RegExp(s.exclude_pattern, "i") : null; const keepRe = s.include_pattern ? new RegExp(s.include_pattern, "i") : null;
  const seen = new Set(state.seen); const old = (t: string) => { const ys = [...t.matchAll(/(?<!\d)(19|20)\d{2}(?!\d)/g)].map((m) => Number(m[0])); return !!s.min_year && ys.length > 0 && Math.max(...ys) < s.min_year; };
  const links: Link[] = []; let pages = 0; let stopped = "";
  try {
    while (state.queue.length && Date.now() < until - 3000) {
      const n = state.queue.shift()!; if (seen.has(n.url)) continue; seen.add(n.url); pages++;
      const $ = cheerio.load(await getText(n.url, opt)); const kids: TreeNode[] = [];
      const add = (url: string, name: string) => { const t = [...n.trail, name]; if (!seen.has(url) && !old(name) && !kids.some((k) => k.url === url)) kids.push({ url, trail: t }); };
      $("a[href]").each((_, a) => {
        let u: URL; try { u = new URL(($(a).attr("href") || "").trim(), n.url); } catch { return; }
        if (!/^https?:$/.test(u.protocol)) return; u.hash = ""; const url = u.toString(); const name = clean($(a).text());
        if (linkRe.test(u.pathname + u.search)) {
          const file = name || decodeURIComponent(u.pathname.split("/").pop() || "");
          const heading = n.trail.join(" > "); const all = `${decodeURIComponent(url)} ${file} ${heading}`;
          if ((skipRe && skipRe.test(all)) || (keepRe && !keepRe.test(all)) || old(heading)) return;
          if (!links.some((l) => l.url === url)) links.push({ url, link_text: file.replace(/\.pdf$/i, "").slice(0, 300), row_text: `${file} · ${heading}`.slice(0, 300), heading: heading.slice(0, 300) });
        } else if (followRe && u.host === new URL(s.url).host && followRe.test(url)) add(url, name || decodeURIComponent(u.searchParams.get("path")?.split("/").pop() || u.pathname.split("/").pop() || ""));
      });
      if (cfg.attr && cfg.url) $(`[${cfg.attr}]`).each((_, el) => {
        const v = $(el).attr(cfg.attr!) || ""; if (!v) return;
        const url = new URL(cfg.url!.replace("{v}", encodeURIComponent(v)), s.url).toString();
        add(url, clean($(el).text()) || v.split("/").pop() || v);
      });
      state.queue.unshift(...kids); // depth first: one branch is finished before the next starts
    }
  } catch (e) { stopped = (e as Error).message; }
  state.seen = [...seen].slice(-5000);
  if (!state.queue.length && !stopped) state.walkedAt = Date.now();
  log(`${s.name}: ${pages} folder page(s), ${links.length} paper(s)${stopped ? `; stopped: ${stopped}` : ""}`);
  return { links, state, note: `Folders: ${pages} read, ${links.length} paper link(s)${stopped ? `; paused — ${stopped.slice(0, 80)}` : state.queue.length ? `; ${state.queue.length} folder(s) left for the next run` : "; whole tree read"}` };
}

// "github": a public GitHub repository of question papers (students' collections, e.g. VIT's CAT/FAT papers). One call to
// GitHub's API lists every file; each PDF is read from raw.githubusercontent.com. The paper's name is its course folder
// (the first folder under cfg.root: "all papers/Calculus/bhopal/MAT1011 CAT1.pdf" → "Calculus"), and the whole folder trail
// plus the file name go in the heading and row text, so session (CAT 1 / FAT) and year rules can read them. Listed again
// every cfg.rewalkDays (7) for new uploads; papers already seen are skipped by the crawler itself.
type GhState = { cfg?: { repo?: string; branch?: string; root?: string; rewalkDays?: number }; listedAt?: number | null };
export function githubLinks(s: Source, cfg: NonNullable<GhState["cfg"]>, paths: string[]): Link[] {
  const linkRe = new RegExp(s.link_pattern, "i"); const skipRe = s.exclude_pattern ? new RegExp(s.exclude_pattern, "i") : null;
  const keepRe = s.include_pattern ? new RegExp(s.include_pattern, "i") : null; const root = cfg.root || "";
  const links: Link[] = [];
  for (const p of paths) {
    if (!p.startsWith(root) || !linkRe.test(p)) continue;
    const parts = p.slice(root.length).split("/"); const file = parts.pop() || ""; if (!file) continue;
    const course = clean(parts[0] || file.replace(/\.pdf$/i, "")); const heading = parts.join(" > ");
    if ((skipRe && skipRe.test(p)) || (keepRe && !keepRe.test(p))) continue;
    links.push({ url: `https://raw.githubusercontent.com/${cfg.repo}/${cfg.branch || "main"}/${p.split("/").map(encodeURIComponent).join("/")}`,
      link_text: course.slice(0, 300), row_text: `${file} · ${heading}`.slice(0, 300), heading: heading.slice(0, 300) });
  }
  return links;
}
export async function githubDiscover(s: Source, _until: number, log: (m: string) => void = () => {}): Promise<Discovered> {
  const prev = (s.adapter_state || {}) as GhState; const cfg = prev.cfg || {};
  if (!cfg.repo || !/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) throw new Error("github reader: cfg.repo (owner/name) is missing");
  const days = cfg.rewalkDays ?? 7;
  if (prev.listedAt && Date.now() - prev.listedAt < days * 86400_000) return { links: [], state: prev, note: `Repository listed ${Math.floor((Date.now() - prev.listedAt) / 86400_000)} day(s) ago; listed again after ${days}` };
  const r = await fetch(`https://api.github.com/repos/${cfg.repo}/git/trees/${encodeURIComponent(cfg.branch || "main")}?recursive=1`, { headers: { accept: "application/vnd.github+json", "user-agent": "RewindPYQ-crawler" } });
  if (!r.ok) throw new Error(`GitHub said ${r.status}`);
  const j = (await r.json()) as { tree?: { path: string; type: string }[]; truncated?: boolean };
  const links = githubLinks(s, cfg, (j.tree || []).filter((t) => t.type === "blob").map((t) => t.path));
  log(`${s.name}: ${links.length} paper(s) in ${cfg.repo}${j.truncated ? " (list cut short by GitHub)" : ""}`);
  return { links, state: { ...prev, cfg, listedAt: Date.now() }, note: `${cfg.repo}: ${links.length} paper link(s)` };
}

// "list": addresses and names checked by us beforehand (cfg.links, scripts/jeeMain.ts), for a site whose own list is wrong
// or behind a form. Handed over once; the list is then dropped from the source's row.
export async function listDiscover(s: Source): Promise<Discovered> {
  const { links = [], ...cfg } = ((s.adapter_state?.cfg || {}) as { links?: [string, string][] });
  return { links: links.map(([url, link_text]) => ({ url, link_text, row_text: "", heading: "" })), state: { cfg }, note: `${links.length} checked paper(s)` };
}

export const ADAPTERS: Record<string, typeof jpscDiscover> = { jpsc: jpscDiscover, bpsc: bpscDiscover, tree: treeDiscover, github: githubDiscover, list: listDiscover };
