// Finds the same question paper published twice (lib/dupes) across the whole catalogue:
//   1. the same file uploaded twice: same size at the same university/board, the same bytes, under the same course (one
//      file under two courses is a paper they share, and stays on both);
//   2. the same printed questions: the paper's text (typed-out version, or the text the readers got from its PDF)
//      compared with every other paper's (MinHash pairs, then an exact comparison).
// "same" (same university/board, year, set and language; nearly identical) → merged: the better copy stays, the other
// is unpublished and its address forwards to the one kept (paper_merges); saved copies move over. "check" → Admin →
// Duplicates (paper_dupes), for a person. --dry: report only (dupes-report.json), nothing changes.
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/dupes.ts [--dry] [max merges]
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { d1All, d1Batch } from "../lib/d1";
import { lsh, overlap, pieces, signature, verdict, type Side } from "../lib/dupes";
import { readFile } from "./siteFiles";

async function main() {
  const DRY = process.argv.includes("--dry");
  const MAX_MERGES = Number(process.argv.find((a) => /^\d+$/.test(a)) || 300);
  type P = Side & { program_id: string; title: string; file_path: string | null; file_size: number | null; created_at: string; origin: string | null; has_content: number; marks: string | null; rid: number };

  // every published paper, a page at a time by rowid
  const papers: P[] = []; let after = 0;
  for (;;) {
    const page = await d1All<P>(`SELECT p.rowid AS rid, p.id, g.body_id, s.program_id, p.year, p.variant, p.language, p.file_path, p.file_size, p.created_at, p.origin,
        p.content IS NOT NULL AS has_content, json_extract(p.content, '$.marks') AS marks, b.name || ' · ' || g.name || ' · ' || s.name || ' · ' || p.year || ' · ' || p.variant AS title
      FROM papers p JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id
      WHERE p.published AND p.rowid > ? ORDER BY p.rowid LIMIT 1000`, [after]);
    if (!page.length) break; for (const r of page) r.pieces = 0; papers.push(...page); after = page[page.length - 1].rid;
  }
  const byId = new Map(papers.map((p) => [p.id, p]));
  console.log(`${papers.length} published papers`);

  // text of each paper: the typed-out version first, else the readers' text
  const text = new Map<string, string>();
  const strings = (json: string) => [...json.matchAll(/"(?:text|title|note)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\n/g, " ")).join(" ");
  for (let a = 0; ; ) {
    const page = await d1All<{ rid: number; id: string; content: string }>("SELECT rowid AS rid, id, content FROM papers WHERE published AND content IS NOT NULL AND rowid > ? ORDER BY rowid LIMIT 200", [a]);
    if (!page.length) break; for (const r of page) text.set(r.id, strings(r.content)); a = page[page.length - 1].rid;
  }
  try {
    for (let a = 0; ; ) {
      const page = await d1All<{ rid: number; id: string; text: string }>("SELECT rowid AS rid, id, text FROM paper_text WHERE text IS NOT NULL AND rowid > ? ORDER BY rowid LIMIT 300", [a]);
      if (!page.length) break; for (const r of page) if (!text.has(r.id) && byId.has(r.id)) text.set(r.id, r.text); a = page[page.length - 1].rid;
    }
  } catch (e) { console.warn("paper_text:", (e as Error).message); }
  console.log(`${text.size} papers have text to compare`);

  type Pair = { a: string; b: string; score: number; how: string; verdict: "same" | "check" };
  const pairs: Pair[] = [];
  // 1) the same text
  const sets = new Map<string, Set<number>>();
  for (const [id, t] of text) { const s = pieces(t); if (s.size >= 40) { sets.set(id, s); byId.get(id)!.pieces = s.size; } }
  for (const [a, b] of lsh([...sets].map(([id, s]) => ({ id, sig: signature(s) })))) {
    const score = overlap(sets.get(a)!, sets.get(b)!); const v = verdict(byId.get(a)!, byId.get(b)!, score);
    if (v) pairs.push({ a, b, score: Math.round(score * 100) / 100, how: "text", verdict: v });
  }
  // 2) the same file: same size at the same university/board, then the same bytes
  const bySize = new Map<string, P[]>();
  for (const p of papers) if (p.file_path?.startsWith("r2/") && p.file_size) { const k = `${p.body_id}:${p.file_size}`; const l = bySize.get(k); if (l) l.push(p); else bySize.set(k, [p]); }
  const hashOf = new Map<string, string>();
  for (const group of bySize.values()) {
    if (group.length < 2 || group.length > 8) continue;
    for (const p of group) { try { hashOf.set(p.id, createHash("sha256").update(await readFile(null, p.file_path!)).digest("hex")); } catch { /* skip */ } }
    for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
      const x = group[i], y = group[j]; if (!hashOf.get(x.id) || hashOf.get(x.id) !== hashOf.get(y.id)) continue;
    // one file under two courses is a paper they share (e.g. a commission's common General Studies paper), not a copy
    if (x.program_id !== y.program_id) continue;
      const sameExam = x.year === y.year && x.variant.toLowerCase() === y.variant.toLowerCase() && x.language === y.language;
      if (!pairs.some((p) => (p.a === x.id && p.b === y.id) || (p.a === y.id && p.b === x.id))) pairs.push({ a: x.id, b: y.id, score: 1, how: "same file", verdict: sameExam ? "same" : "check" });
    }
  }

  // which copy stays: the one with its own PDF and no other website's mark, then the older one (its address is the known one)
  const worth = (p: P) => (p.file_path ? 2 : 0) + (!p.marks || p.marks === "[]" ? 1 : 0);
  const keepOf = (x: P, y: P) => (worth(x) !== worth(y) ? (worth(x) > worth(y) ? [x, y] : [y, x]) : x.created_at <= y.created_at ? [x, y] : [y, x]);
  let done = new Set<string>(); try { done = new Set((await d1All<{ a: string; b: string }>("SELECT a, b FROM paper_dupes")).map((r) => `${r.a}|${r.b}`)); } catch { /* table not there yet */ }

  const gone = new Set<string>(); const report: object[] = []; let merged = 0, toCheck = 0;
  for (const pr of pairs.sort((p, q) => q.score - p.score)) {
    const x = byId.get(pr.a)!, y = byId.get(pr.b)!;
    if (gone.has(x.id) || gone.has(y.id)) continue;
    const [keep, drop] = keepOf(x, y);
    report.push({ verdict: pr.verdict, score: pr.score, how: pr.how, keep: `${keep.title} (${keep.id})`, drop: `${drop.title} (${drop.id})` });
    if (pr.verdict === "same" && merged < MAX_MERGES) {
      merged++; gone.add(drop.id);
      if (!DRY) await d1Batch([
        { sql: "UPDATE papers SET published = 0 WHERE id = ?", params: [drop.id] },
        { sql: "INSERT OR REPLACE INTO paper_merges (from_id, to_id, score, how) VALUES (?, ?, ?, ?)", params: [drop.id, keep.id, pr.score, pr.how] },
        { sql: "UPDATE paper_merges SET to_id = ? WHERE to_id = ?", params: [keep.id, drop.id] },
        { sql: "INSERT OR IGNORE INTO saved_papers (user_id, paper_id, created_at) SELECT user_id, ?, created_at FROM saved_papers WHERE paper_id = ?", params: [keep.id, drop.id] },
        { sql: "DELETE FROM saved_papers WHERE paper_id = ?", params: [drop.id] },
      ]);
    } else if (pr.verdict === "check" || pr.verdict === "same") {
      const [a, b] = [keep.id, drop.id]; if (done.has(`${a}|${b}`) || done.has(`${b}|${a}`)) continue;
      toCheck++;
      if (!DRY) await d1Batch([{ sql: "INSERT OR IGNORE INTO paper_dupes (a, b, score, how) VALUES (?, ?, ?, ?)", params: [a, b, pr.score, pr.how] }]);
    }
  }
  writeFileSync("dupes-report.json", JSON.stringify(report, null, 1));
  console.log(`done: ${merged} merged, ${toCheck} for Admin → Duplicates${DRY ? " (dry run: nothing changed)" : ""}`);
  for (const r of report.slice(0, 40)) console.log(JSON.stringify(r));
}
main().catch((e) => { console.error(e); process.exit(1); });
