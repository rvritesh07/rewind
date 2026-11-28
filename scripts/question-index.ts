// Builds each subject's question file for the question search (lib/questions Shard → R2 r2/qindex/<subject>.json).
// Runs on GitHub Actions after papers are read. Only subjects whose typed-out papers changed are rebuilt.
//   DATA_SYNC_KEY=… TRANSFORMERS=<path to transformers.node.mjs> node --conditions=react-server --import tsx scripts/question-index.ts [minutes]
// Meaning vectors: transformers.js (Node) with the same all-MiniLM-L6-v2 file the site serves (public/models).
import { createHash } from "node:crypto";
import { d1All } from "../lib/d1";
import { flatten, packVectors, repeats, DIM, type Shard } from "../lib/questions";
import type { PaperContent } from "../lib/rebuild/types";
import { SITE, presign } from "./siteFiles";

const deadline = Date.now() + Number(process.argv[2] || 20) * 60_000;
const KEY = () => (process.env.DATA_SYNC_KEY || "").trim();
type Row = { id: string; subject_id: string; year: number; variant: string; content: string; rid: number };

async function readJSON<T>(path: string): Promise<T | null> {
  const l = await fetch(`${SITE}/api/storage/presign`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${KEY()}` }, body: JSON.stringify({ path, get: true }) });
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
  const manifest = (await readJSON<Record<string, string>>("r2/qindex/manifest.json")) || {};
  const hash = (rs: Row[]) => createHash("sha1").update(rs.map((r) => `${r.id}:${r.year}:${r.variant}:${r.content.length}`).sort().join("|")).digest("hex").slice(0, 16);
  const todo = [...bySubject].filter(([s, rs]) => manifest[s] !== hash(rs));
  console.log(`${bySubject.size} subjects with typed-out papers, ${todo.length} to (re)build`);
  if (!todo.length) return;

  const { pipeline, env } = await import(process.env.TRANSFORMERS || "@huggingface/transformers");
  env.allowRemoteModels = false; env.localModelPath = `${process.cwd()}/public/models/`; // run from the repo root
  const embed = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });

  let built = 0, questions = 0;
  for (const [subject, rs] of todo) {
    if (Date.now() > deadline) { console.log("time's up; the rest next run"); break; }
    const papers: Shard["papers"] = []; const q: Shard["q"] = [];
    for (const r of rs.sort((a, b) => b.year - a.year)) {
      let c: PaperContent; try { c = JSON.parse(r.content); } catch { continue; }
      const qs = flatten(c); if (!qs.length) continue;
      const pi = papers.push([r.id, r.year, r.variant]) - 1;
      for (const x of qs) q.push([pi, x.anchor, x.n, x.text, x.marks]);
    }
    if (q.length) {
      const vec = new Float32Array(q.length * DIM);
      for (let i = 0; i < q.length; i += 32) {
        const out = await embed(q.slice(i, i + 32).map((x) => x[3]), { pooling: "mean", normalize: true });
        vec.set(out.data as Float32Array, i * DIM);
      }
      const shard: Shard = { v: 1, subject, built: new Date().toISOString(), papers, q, e: packVectors(vec), rep: repeats(vec, q.map((x) => x[0])) };
      await writeJSON(`r2/qindex/${subject}.json`, shard);
      built++; questions += q.length;
    }
    manifest[subject] = hash(rs);
  }
  await writeJSON("r2/qindex/manifest.json", manifest);
  console.log(`built ${built} subject files, ${questions} questions`);
}
main().catch((e) => { console.error(e); process.exit(1); });
