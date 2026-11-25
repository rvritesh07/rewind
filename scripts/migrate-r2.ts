// Moves paper PDFs from Supabase Storage (1 GB free) to Cloudflare R2 (10 GB free). Safe to re-run.
//   NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/migrate-r2.ts [minutes]
// Each file: copy to R2 → read it back and compare bytes → point the database at the copy → remove the Supabase original.
import { createClient } from "@supabase/supabase-js";
import { coreClient } from "../lib/coreDb";
import { readFile, presign, putSigned } from "./siteFiles";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }
// catalogue and paper tables are on Cloudflare D1 now (lib/coreDb); files, sign-in and the rest still via Supabase
const sb = coreClient(null, createClient(url, key, { auth: { persistSession: false } }));
const deadline = Date.now() + Number(process.argv[2] || 30) * 60_000;
const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

async function nextPaths(skip: Set<string>): Promise<string[]> {
  const out = new Set<string>();
  for (const t of ["papers", "crawl_items"] as const) {
    const { data, error } = await sb.from(t).select("file_path").not("file_path", "is", null).not("file_path", "like", "r2/%").limit(60);
    if (error) throw error;
    for (const r of data || []) if (!skip.has(r.file_path)) out.add(r.file_path);
  }
  return [...out].slice(0, 40);
}

async function moveOne(old: string) {
  const src = await readFile(sb, old);
  const s = await presign(old); if (!s) throw new Error("R2 switched off");
  await putSigned(s.url, src);
  const back = await readFile(sb, s.path);
  if (!same(src, back)) throw new Error("copy on R2 doesn't match");
  for (const t of ["papers", "crawl_items"]) { const { error } = await sb.from(t).update({ file_path: s.path }).eq("file_path", old); if (error) throw error; }
  const rm = await sb.storage.from("papers").remove([old]); if (rm.error) console.log(`  (couldn't remove old copy ${old}: ${rm.error.message})`);
  return src.length;
}
async function withRetry(old: string) {
  let last: Error | null = null;
  for (let a = 1; a <= 3; a++) { try { return await moveOne(old); } catch (e) { last = e as Error; console.log(`  retry ${a}/3 ${old}: ${last.message}`); await new Promise((r) => setTimeout(r, 3000 * a)); } }
  throw last;
}

async function main() {
  const probe = await presign("probe/check.pdf");
  if (!probe) { console.error("R2 is not set up on the site yet (R2 env vars missing in Vercel). Nothing moved."); process.exit(1); }
  let moved = 0, bytes = 0; const failed: string[] = []; const skip = new Set<string>();
  while (Date.now() < deadline) {
    const paths = await nextPaths(skip); if (!paths.length) break;
    // 4 at a time
    for (let i = 0; i < paths.length && Date.now() < deadline; i += 4) {
      await Promise.all(paths.slice(i, i + 4).map(async (old) => {
        try { const n = await withRetry(old); moved++; bytes += n; console.log(`moved ${old} (${mb(n)})`); }
        catch (e) { failed.push(old); skip.add(old); console.log(`FAILED ${old}: ${(e as Error).message}`); }
      }));
    }
  }
  const { count } = await sb.from("papers").select("id", { count: "exact", head: true }).not("file_path", "is", null).not("file_path", "like", "r2/%");
  console.log(`\nMoved ${moved} files (${mb(bytes)}) to R2. Failed after 3 tries: ${failed.length}. Papers still on Supabase: ${count ?? "?"}.`);
  for (const f of failed) console.log("  still on Supabase: " + f);
  // Only fail the job if something could not be moved even after retries.
  if (failed.length) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
