// Types out papers that only have a PDF, so every paper page can show its questions and the question search can find
// them. Runs on GitHub Actions (.github/workflows/read-papers.yml) with three readers, fastest first:
//   Marker (--mode fast: CPU, built-in OCR for 80+ scripts incl. Hindi) → MinerU for papers Marker read badly
//   → Marker's Surya mode (a vision model, on CPU through llama.cpp) for the few still left.
// The markdown goes through the same rules reader as uploads (lib/rebuild/parse). Every result is kept in paper_text
// (the text, its score, which reader); a paper page shows it only when it scores like an auto-published upload
// (≥ 70, 3+ questions, readable) and the paper has no typed-out version yet.
//   list <dir> <n> [i/k]           pick the next papers and download their PDFs into <dir>; i/k: machine i of k takes its own share
//   save <engine> <outDir> <dir> [ids]  read the readers' markdown for the papers in <dir>/list.json (or only the ids
//                                  in the file given) and save it; writes <dir>/retry.txt with the ones still not good
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { d1All, d1Batch, d1JobStop } from "../lib/d1";
import { mdLines } from "../lib/rebuild/markdown";
import { parsePaper } from "../lib/rebuild/parse";
import type { PaperContent } from "../lib/rebuild/types";
import { readFile } from "./siteFiles";

const GOOD = 70;
type Item = { id: string; file_path: string };

async function list(dir: string, n: number, share = "0/1") {
  mkdirSync(join(dir, "in"), { recursive: true });
  // the readers' results are saved to D1: past the jobs' share of today's reads or writes, read nothing (next run)
  const stop = await d1JobStop();
  if (stop) { writeFileSync(join(dir, "list.json"), "[]"); console.log(`Not today: ${stop}`); return; }
  // papers whose subject has another year first (only those can show a question that came back), then the most opened;
  // each paper is tried once by the first reader (a row in paper_text marks it tried)
  const [i, k] = share.split("/").map(Number);
  const rows = await d1All<Item>(`SELECT p.id, p.file_path FROM papers p LEFT JOIN paper_text t ON t.id = p.id
    WHERE p.published AND p.content IS NULL AND p.file_path IS NOT NULL AND t.id IS NULL AND p.rowid % ? = ?
    ORDER BY EXISTS (SELECT 1 FROM papers o WHERE o.subject_id = p.subject_id AND o.year <> p.year AND o.published) DESC, p.downloads DESC LIMIT ?`, [k, i, n]);
  const got: Item[] = [];
  for (const r of rows) {
    try { writeFileSync(join(dir, "in", `${r.id}.pdf`), await readFile(null, r.file_path)); got.push(r); }
    catch (e) { console.log("download failed", r.id, (e as Error).message); await note(r.id, "download", null, String((e as Error).message)); }
  }
  writeFileSync(join(dir, "list.json"), JSON.stringify(got));
  console.log(`${got.length} papers to read`);
}

async function note(id: string, engine: string, c: PaperContent | null, error: string | null, text = "") {
  const q = c?.quality;
  await d1Batch([{ sql: `INSERT INTO paper_text (id, engine, pages, chars, questions, score, text, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET engine = excluded.engine, pages = excluded.pages, chars = excluded.chars, questions = excluded.questions,
      score = excluded.score, text = excluded.text, error = excluded.error, at = excluded.at
    WHERE excluded.score > COALESCE(paper_text.score, -1)`, params: [id, engine, c?.pages ?? null, text.length, q?.questions ?? null, q?.score ?? -1, text.slice(0, 200_000) || null, error] }]);
}

/** Where each reader leaves a paper's markdown. */
function markdownOf(engine: string, out: string, id: string): string | null {
  const cands = engine === "mineru" ? [join(out, `${id}.md`)] : [join(out, id, `${id}.md`), join(out, `${id}.md`)];
  for (const f of cands) if (existsSync(f)) return readFileSync(f, "utf8");
  // some versions nest one level deeper
  const d = join(out, id); if (existsSync(d)) for (const f of readdirSync(d)) if (f.endsWith(".md")) return readFileSync(join(d, f), "utf8");
  return null;
}

async function save(engine: "marker" | "mineru" | "surya", out: string, dir: string, idsFile?: string) {
  const only = idsFile && existsSync(idsFile) ? new Set(readFileSync(idsFile, "utf8").split("\n").filter(Boolean)) : null;
  const items = (JSON.parse(readFileSync(join(dir, "list.json"), "utf8")) as Item[]).filter((x) => !only || only.has(x.id));
  const retry: string[] = []; let good = 0, weak = 0, none = 0;
  for (const it of items) {
    const md = markdownOf(engine, out, it.id);
    if (md === null) { none++; retry.push(it.id); continue; }
    const { lines, pages } = mdLines(md); const c = parsePaper(lines, pages); c.by = "rules"; c.reader = engine;
    const q = c.quality!; const ok = q.score >= GOOD && q.questions >= 3 && !q.garbled;
    await note(it.id, engine, c, null, md);
    if (ok) {
      // only papers still without a typed-out version (an upload or the AI reader may have done it meanwhile)
      await d1Batch([{ sql: "UPDATE papers SET content = ? WHERE id = ? AND content IS NULL", params: [JSON.stringify(c), it.id] }]);
      good++;
    } else { weak++; retry.push(it.id); }
  }
  writeFileSync(join(dir, "retry.txt"), retry.join("\n"));
  console.log(`${engine}: ${good} typed out, ${weak} not good enough, ${none} not read → ${retry.length} for the next reader`);
}

const [cmd, a, b, c, d] = process.argv.slice(2);
(cmd === "list" ? list(a, Number(b) || 40, c) : cmd === "save" ? save(a as "marker", b, c, d) : Promise.reject(new Error("usage: list <dir> <n> [i/k] | save <engine> <outDir> <dir>")))
  .catch((e) => { console.error(e); process.exit(1); });
