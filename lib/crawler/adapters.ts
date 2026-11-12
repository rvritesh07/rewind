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

export const ADAPTERS: Record<string, typeof jpscDiscover> = { jpsc: jpscDiscover };
