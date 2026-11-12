import * as cheerio from "cheerio";
import { getText, postForm } from "./fetcher";
import type { Link, Source } from "./types";

// Site readers for official pages whose paper list is behind a form instead of plain links.
export type Discovered = { links: Link[]; state: Record<string, unknown>; note: string };
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

// JPSC "Previous Exam Question Paper(s)" (https://www.jpsc.gov.in/sam_question_paper.php):
// pick an exam → the page lists its papers → posting exam + paper redirects to the PDF's fixed address
// ("/previous year qp/<exam folder>/<paper>.pdf"). We record that fixed address; nothing is downloaded here.
// The exam list is long, so each run reads the three newest exams plus the next few in turn (state.next), and remembers
// addresses it has already found (state.known) so later runs skip them.
export async function jpscDiscover(s: Source, until: number, log: (m: string) => void = () => {}): Promise<Discovered> {
  const opt = { skipRobots: !!s.ignore_robots };
  const state = { next: 0, known: {} as Record<string, string>, ...(s.adapter_state || {}) } as { next: number; known: Record<string, string> };
  const keepRe = s.include_pattern ? new RegExp(s.include_pattern, "i") : null;
  const skipRe = s.exclude_pattern ? new RegExp(s.exclude_pattern, "i") : null;
  const $ = cheerio.load(await getText(s.url, opt));
  const exams = $("select[name=exam_name] option").toArray().map((o) => ({ v: ($(o).attr("value") || "").trim(), name: clean($(o).text()) }))
    .filter((e) => /^\d+$/.test(e.v) && (!keepRe || keepRe.test(e.name)));
  if (!exams.length) return { links: [], state, note: "No exams in the list (page changed?)" };
  if (state.next >= exams.length) state.next = 0;
  const order = [...new Set([0, 1, 2].filter((i) => i < exams.length).concat(Array.from({ length: exams.length }, (_, k) => (state.next + k) % exams.length)))];
  const links: Link[] = []; let done = 0; let resolved = 0;
  for (const i of order) {
    if (Date.now() > until) break;
    const ex = exams[i];
    const page = cheerio.load(await (await postForm(s.url, { exam_name: ex.v }, opt)).text());
    const papers = page("select[name=subject] option").toArray().map((o) => ({ v: (page(o).attr("value") || "").trim(), name: clean(page(o).text()) })).filter((p) => p.v);
    let complete = true;
    for (const p of papers) {
      const key = `${ex.name}|${p.v}`;
      let url = state.known[key];
      if (!url) {
        if (Date.now() > until) { complete = false; break; }
        const r = await postForm(s.url, { exam_name: ex.v, subject: p.v, submit: "Click Here To Download" }, opt);
        const ct = r.headers.get("content-type") || ""; url = r.url;
        await r.body?.cancel().catch(() => {});
        if (!/pdf/i.test(ct) || !/\.pdf(\?|$)/i.test(new URL(url).pathname)) { log(`JPSC: ${ex.name} / ${p.name}: no PDF (${ct})`); continue; }
        state.known[key] = url; resolved++;
      }
      if (skipRe && skipRe.test(`${url} ${p.name}`)) continue;
      links.push({ url, link_text: p.name, row_text: `${p.name} · ${ex.name}`, heading: ex.name });
    }
    if (complete && i === state.next) state.next = (state.next + 1) % exams.length;
    if (complete) done++;
  }
  return { links, state, note: `JPSC: read ${done} of ${exams.length} exam(s), ${resolved} new paper address(es)` };
}

export const ADAPTERS: Record<string, typeof jpscDiscover> = { jpsc: jpscDiscover };
