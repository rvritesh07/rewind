// Builds each subject's question file for the question search (lib/questions Shard → R2 r2/qindex/<subject>.json).
// Runs on GitHub Actions after papers are read. Only subjects whose typed-out papers changed are rebuilt.
//   DATA_SYNC_KEY=… TRANSFORMERS=<path to transformers.node.mjs> node --conditions=react-server --import tsx scripts/question-index.ts [minutes]
// Meaning vectors: transformers.js (Node) with the same all-MiniLM-L6-v2 file the site serves (public/models).
import { createHash } from "node:crypto";
import { d1All } from "../lib/d1";
import { flatten, packVectors, unpackVectors, DIM, type Again, type Shard } from "../lib/questions";
import { comeBack, units, vocab, type Unit } from "../lib/repeats";
import type { PaperContent } from "../lib/rebuild/types";
import { mdLines } from "../lib/rebuild/markdown";
import { looseQuestions } from "../lib/rebuild/loose";
import { parsePaper } from "../lib/rebuild/parse";
import { pageMarks } from "../lib/rebuild/textLayer";
import { judge, onlyQuestions, type Verdicts } from "./repeatJudge";
import { presign, sitePost } from "./siteFiles";

const RULES = "5"; // change it when lib/repeats finds repeats differently: every subject is worked out again, its vectors reused
const deadline = Date.now() + Number(process.argv[2] || 20) * 60_000;
type Row = { id: string; subject_id: string; year: number; variant: string; content: string; rid: number };

async function readJSON<T>(path: string): Promise<T | null> {
  const l = await sitePost("/api/storage/presign", { path, get: true });
  const j = (await l.json().catch(() => ({}))) as { url?: string }; if (!j.url) return null;
  const r = await fetch(j.url); return r.ok ? ((await r.json()) as T) : null;
}
async function writeJSON(path: string, data: unknown) {
  const s = await presign(path); if (!s) throw new Error("R2 not set up on the site");
  const r = await fetch(s.url, { method: "PUT", body: JSON.stringify(data), headers: { "content-type": "application/json" } });
  if (!r.ok) throw new Error(`R2 upload failed (${r.status})`);
}

async function main() {
  // every typed-out published paper, a page at a time by rowid (each page reads only its own rows)
  const bySubject = new Map<string, Row[]>(); let after = 0;
  for (;;) {
    const page = await d1All<Row>("SELECT rowid AS rid, id, subject_id, year, variant, content FROM papers WHERE rowid > ? AND published AND content IS NOT NULL ORDER BY rowid LIMIT 100", [after]);
    for (const r of page) bySubject.set(r.subject_id, [...(bySubject.get(r.subject_id) || []), r]);
    if (page.length < 100) break; after = page[page.length - 1].rid;
  }
  // papers read (paper_text) but not shown typed out: searchable too, when questions can be told apart in their text.
  // Their questions link to the paper itself (its page shows the PDF, so there's no question to jump to).
  after = 0;
  for (;;) {
    const page = await d1All<{ rid: number; id: string; subject_id: string; year: number; variant: string; text: string }>(`SELECT t.rowid AS rid, p.id, p.subject_id, p.year, p.variant, t.text
      FROM paper_text t JOIN papers p ON p.id = t.id WHERE t.rowid > ? AND p.published AND p.content IS NULL AND t.text IS NOT NULL ORDER BY t.rowid LIMIT 50`, [after]);
    for (const r of page) {
      const { lines, pages } = mdLines(pageMarks(r.text)); const c = parsePaper(lines, pages); c.untyped = true;
      // the rules reader found next to nothing: cut it the looser way (lib/rebuild/loose)
      if (c.quality!.questions < 5 || c.quality!.score < 40) { const s = looseQuestions(lines); if (flatten({ ...c, sections: s }).length > flatten(c).length) c.sections = s; }
      if (flatten(c).length < 2) continue;
      bySubject.set(r.subject_id, [...(bySubject.get(r.subject_id) || []), { ...r, content: JSON.stringify(c) }]);
    }
    if (page.length < 50) break; after = page[page.length - 1].rid;
  }
  const manifest = (await readJSON<Record<string, string>>("r2/qindex/manifest.json")) || {};
  const hash = (rs: Row[]) => createHash("sha1").update(RULES + rs.map((r) => `${r.id}:${r.year}:${r.variant}:${r.content.length}`).sort().join("|")).digest("hex").slice(0, 16);
  const todo = [...bySubject].filter(([s, rs]) => manifest[s] !== hash(rs));
  console.log(`${bySubject.size} subjects with typed-out papers, ${todo.length} to (re)build`);
  if (!todo.length) return;
  // every question of every paper, once: which words are common, rare, or only a scan's misspelling
  const each = (r: Row, pi: number): Unit[] => { try { return units(JSON.parse(r.content), pi); } catch { return []; } };
  const words = vocab(function* () { for (const rs of bySubject.values()) for (const r of rs) for (const u of each(r, 0)) yield u.text; }());

  const { pipeline, env } = await import(process.env.TRANSFORMERS || "@huggingface/transformers");
  env.allowRemoteModels = false; env.localModelPath = `${process.cwd()}/public/models/`; // run from the repo root
  const embed = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });

  let built = 0, questions = 0, again = 0, withAgain = 0; const DRY = !!process.env.DRY, show: string[] = [];
  // what came back in every changed subject first, so the new lines are read together, a few dozen to a question
  const found = new Map<string, { papers: Shard["papers"]; q: Shard["q"]; back: Again[] }>();
  for (const [subject, rs] of todo) {
    const papers: Shard["papers"] = []; const q: Shard["q"] = []; const us: Unit[] = [];
    for (const r of rs.sort((a, b) => b.year - a.year)) {
      let c: PaperContent; try { c = JSON.parse(r.content); } catch { continue; }
      const qs = flatten(c); if (!qs.length) continue;
      const pi = papers.push([r.id, r.year, r.variant]) - 1; us.push(...units(c, pi));
      for (const x of qs) q.push([pi, c.untyped ? "" : x.anchor, x.n, x.text, x.marks]);
    }
    found.set(subject, { papers, q, back: q.length && new Set(papers.map((p) => p[1])).size > 1 ? comeBack(us, papers.map((p) => p[1]), words) : [] });
  }
  const known = (await readJSON<Verdicts>("r2/qindex/judged.json").catch(() => null)) || {};
  await judge([...found.values()].flatMap((f) => f.back), known);
  if (!DRY) await writeJSON("r2/qindex/judged.json", known);
  const one = async ([subject, rs]: [string, Row[]]) => {
    const { papers, q, back: all } = found.get(subject)!; const { again: back, waiting } = onlyQuestions(all, known);
    if (q.length) {
      again += back.length; if (back.length) withAgain++;
      if (DRY) { for (const g of back) show.push(`${subject} | ${[...new Set(g.at.map((a) => papers[a[0]][1]))].sort().join(",")} | ${g.t.slice(0, 220)}${g.h && g.h !== g.t ? ` || ${g.h.slice(0, 160)}` : ""}`); return; }
      // questions already in the old file keep their vector; only new ones go through the model
      const old = manifest[subject] ? await readJSON<Shard>(`r2/qindex/${subject}.json`).catch(() => null) : null;
      const had = new Map<string, number>(); let ov: Float32Array | null = null; if (old?.e) { ov = unpackVectors(old.e); old.q.forEach((x, i) => had.set(x[3], i)); }
      const vec = new Float32Array(q.length * DIM), fresh: number[] = [];
      q.forEach((x, i) => { const k = had.get(x[3]); if (k === undefined || !ov) fresh.push(i); else vec.set(ov.subarray(k * DIM, (k + 1) * DIM), i * DIM); });
      for (let i = 0; i < fresh.length; i += 32) {
        const ids = fresh.slice(i, i + 32), out = await embed(ids.map((k) => q[k][3]), { pooling: "mean", normalize: true });
        ids.forEach((k, n) => vec.set((out.data as Float32Array).subarray(n * DIM, (n + 1) * DIM), k * DIM));
      }
      await writeJSON(`r2/qindex/${subject}.json`, { v: 1, subject, built: new Date().toISOString(), papers, q, e: packVectors(vec), rep: [], again: back } satisfies Shard);
      built++; questions += q.length;
    } else if (manifest[subject] && !DRY) await writeJSON(`r2/qindex/${subject}.json`, { v: 1, subject, built: new Date().toISOString(), papers: [], q: [], e: "", rep: [], again: [] } satisfies Shard); // nothing left that is a question: the old file goes
    if (!waiting) manifest[subject] = hash(rs); // some lines not read yet: the next run does this subject again
  };
  const queue = [...todo].sort(([a], [b]) => found.get(b)!.back.length - found.get(a)!.back.length); // the ones with something to show first
  await Promise.all(Array.from({ length: 6 }, async () => { for (let s = queue.shift(); s; s = queue.shift()) { if (Date.now() > deadline) { queue.length = 0; console.log("time's up; the rest next run"); break; } await one(s).catch(() => one(s!)).catch((e) => console.log(`${s![0]}: ${e} (next run)`)); } }));
  console.log(`${again} questions came back in another year, in ${withAgain} subjects`);
  if (DRY) { for (const l of show) console.log(l); return; }
  await writeJSON("r2/qindex/manifest.json", manifest);
  console.log(`built ${built} subject files, ${questions} questions`);
}
main().catch((e) => { console.error(e); process.exit(1); });
