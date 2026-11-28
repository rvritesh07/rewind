import "server-only";
import { createHash } from "crypto";
import { d1All, d1Batch, marks } from "./d1";
import { firstPageThumb } from "./crawler/pdfsplit";
import { bandsOf, hamming } from "./prints.core";

// Fingerprints of published papers, to catch the same paper arriving twice (from two websites, or uploaded again).
// - sha: the exact file. Same bytes = certainly the same paper.
// - ph: a perceptual hash of the first page (sharp-phash, MIT), drawn the same way as the list thumbnails. A re-saved
//   or re-compressed copy stays within a few bits; a different paper, even from the same board and layout, was 26+ bits
//   away in tests. Found by 8 "bands" of 8 bits: two hashes at most 7 bits apart always share one band exactly, so a
//   lookup is a few indexed rows, never a scan of every paper.
export const NEAR = 7;
let ready = false;
async function ensure() {
  if (ready) return;
  await d1Batch([{ sql: "CREATE TABLE IF NOT EXISTS paper_prints (k TEXT NOT NULL, ref TEXT NOT NULL, ph TEXT, PRIMARY KEY (k, ref))" }]);
  ready = true;
}
export const shaOf = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
export async function phashOf(bytes: Uint8Array): Promise<string | null> {
  try {
    const phash = (await import("sharp-phash")).default as unknown as (b: Buffer) => Promise<string>;
    const bits = await phash(await firstPageThumb(bytes, 320));
    return BigInt(`0b${bits}`).toString(16).padStart(16, "0");
  } catch { return null; }
}

export type Print = { sha: string; ph: string | null; same?: string; like?: { ref: string; d: number } };
/** What this file matches among published papers: `same` = an identical file, `like` = a near copy (closest one). */
export async function checkPrint(bytes: Uint8Array): Promise<Print> {
  await ensure();
  const sha = shaOf(bytes);
  const same = (await d1All<{ ref: string }>("SELECT ref FROM paper_prints WHERE k = ? LIMIT 1", [`s:${sha}`]))[0]?.ref;
  if (same) return { sha, ph: null, same };
  const ph = await phashOf(bytes); if (!ph) return { sha, ph };
  const keys = bandsOf(ph);
  const rows = await d1All<{ ref: string; ph: string }>(`SELECT DISTINCT ref, ph FROM paper_prints WHERE k IN (${marks(keys)})`, keys);
  let like: Print["like"];
  for (const r of rows) { if (!r.ph) continue; const d = hamming(ph, r.ph); if (d <= NEAR && (!like || d < like.d)) like = { ref: r.ref, d }; }
  return { sha, ph, like };
}
/** Remember a published paper's fingerprints. Never throws: a missing print only means a missed duplicate later. */
export async function rememberPrint(ref: string, p: Pick<Print, "sha" | "ph">) {
  try {
    await ensure();
    const rows = [[`s:${p.sha}`, ref, p.ph], ...(p.ph ? bandsOf(p.ph).map((k) => [k, ref, p.ph]) : [])];
    await d1Batch([{ sql: `INSERT INTO paper_prints (k, ref, ph) VALUES ${rows.map(() => "(?, ?, ?)").join(",")} ON CONFLICT (k, ref) DO NOTHING`, params: rows.flat() }]);
  } catch (e) { console.error("print", (e as Error).message); }
}

/** Fingerprints for papers published before this existed (or approved by hand in the Inbox): a few per crawler round,
 *  oldest first, following a cursor (d1_meta "prints") so each paper is read once. Reads only the rows it handles. */
export async function backfillPrints(opts: { limit?: number; deadline: number }) {
  await ensure();
  const at = Number((await d1All<{ v: string }>("SELECT v FROM d1_meta WHERE k = 'prints'"))[0]?.v || 0);
  const rows = await d1All<{ r: number; id: string; file_path: string }>("SELECT rowid r, id, file_path FROM papers WHERE rowid > ? AND published AND file_path IS NOT NULL ORDER BY rowid LIMIT ?", [at, opts.limit ?? 12]);
  let last = at, done = 0;
  for (const p of rows) {
    if (Date.now() > opts.deadline) break;
    try { const { storedPdf } = await import("./aiServer"); const b = await storedPdf(p.file_path); await rememberPrint(p.id, { sha: shaOf(b), ph: await phashOf(b) }); done++; }
    catch { /* a file that can't be read is passed over */ }
    last = p.r;
  }
  if (last !== at) await d1Batch([{ sql: "INSERT INTO d1_meta (k, v) VALUES ('prints', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", params: [String(last)] }]);
  return { done, more: rows.length > 0 };
}
