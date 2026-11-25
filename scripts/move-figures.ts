// Moves the diagrams and clean scans of retyped papers from Supabase's public "figures" folder to Cloudflare R2, and
// points the papers at the new home (/fig/<path>, served by the site from R2). Safe to re-run: files already moved
// are skipped. The Supabase originals are kept (they go with Supabase itself, after a final backup).
//   DATA_SYNC_KEY=… npx tsx scripts/move-figures.ts
import { d1All, d1Run } from "../lib/d1";
import { presign, readFile, SITE } from "./siteFiles";

const OLD = "https://eupclkbqfiwuqregmhfa.supabase.co/storage/v1/object/public/figures/";
const TYPES: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

async function main() {
  // every text column of papers / Inbox items that mentions an old figure link
  const spots: { table: string; col: string }[] = [];
  for (const table of ["papers", "crawl_items"]) {
    const cols = await d1All<{ name: string; type: string }>(`PRAGMA table_info(${table})`);
    for (const c of cols) if (/TEXT/i.test(c.type)) {
      const n = (await d1All<{ n: number }>(`SELECT COUNT(*) n FROM ${table} WHERE instr(${c.name}, ?) > 0`, [OLD]))[0]?.n || 0;
      if (n) { spots.push({ table, col: c.name }); console.log(`${table}.${c.name}: ${n} rows`); }
    }
  }
  const paths = new Set<string>();
  for (const s of spots) for (const r of await d1All<{ v: string }>(`SELECT ${s.col} v FROM ${s.table} WHERE instr(${s.col}, ?) > 0`, [OLD]))
    for (const m of String(r.v).matchAll(/https:\/\/eupclkbqfiwuqregmhfa\.supabase\.co\/storage\/v1\/object\/public\/figures\/([A-Za-z0-9/_\-.]+)/g)) paths.add(m[1]);
  console.log(`${paths.size} figure files are linked from papers`);

  let moved = 0; const failed: string[] = [];
  for (const p of paths) {
    try {
      const ext = p.split(".").pop()!.toLowerCase(); if (!TYPES[ext]) throw new Error("not a picture");
      const src = new Uint8Array(await (await fetch(OLD + p).then((r) => { if (!r.ok) throw new Error(`old copy ${r.status}`); return r; })).arrayBuffer());
      const s = await presign(`figures/${p}`); if (!s) throw new Error("R2 is not set up on the site");
      const put = await fetch(s.url, { method: "PUT", body: src, headers: { "content-type": TYPES[ext] } });
      if (!put.ok) throw new Error(`R2 upload ${put.status}`);
      const back = await readFile(null as never, s.path);
      if (!same(src, back)) throw new Error("copy on R2 doesn't match");
      moved++; console.log(`moved ${p} (${Math.round(src.length / 1024)} KB)`);
    } catch (e) { failed.push(p); console.log(`FAILED ${p}: ${(e as Error).message}`); }
  }
  if (failed.length) { console.log(`\n${failed.length} could not be moved — papers were NOT changed. Run again.`); process.exit(1); }

  // all copied and checked: now switch the links (one statement per column)
  for (const s of spots) await d1Run(`UPDATE ${s.table} SET ${s.col} = REPLACE(${s.col}, ?, '/fig/') WHERE instr(${s.col}, ?) > 0`, [OLD, OLD]);
  let left = 0;
  for (const s of spots) left += (await d1All<{ n: number }>(`SELECT COUNT(*) n FROM ${s.table} WHERE instr(${s.col}, ?) > 0`, [OLD]))[0]?.n || 0;
  // spot check: one moved picture opens through the site
  const one = [...paths][0];
  if (one) { const r = await fetch(`${SITE}/fig/${one}`); console.log(`site check /fig/${one}: ${r.status} ${r.headers.get("content-type")}`); }
  console.log(`\nMoved ${moved} figures to R2. Rows still pointing at Supabase: ${left}.`);
  if (left) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
