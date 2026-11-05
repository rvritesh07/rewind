// Moves paper PDFs from Supabase Storage (1 GB free) to Cloudflare R2 (10 GB free). Safe to re-run.
//   NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/migrate-r2.ts [minutes]
// Each file: copy to R2 → read it back and compare bytes → point the database at the copy → remove the Supabase original.
import { createClient } from "@supabase/supabase-js";
import { readFile, presign, putSigned } from "./siteFiles";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });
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

async function main() {
  const probe = await presign("probe/check.pdf");
  if (!probe) { console.error("R2 is not set up on the site yet (R2 env vars missing in Vercel). Nothing moved."); process.exit(1); }
  let moved = 0, bytes = 0, failed = 0; const skip = new Set<string>();
  while (Date.now() < deadline) {
    const paths = await nextPaths(skip); if (!paths.length) break;
    for (const old of paths) {
      if (Date.now() > deadline) break;
      try {
        const src = await readFile(sb, old);
        const s = await presign(old); if (!s) throw new Error("R2 switched off");
        await putSigned(s.url, src);
        const back = await readFile(sb, s.path);
        if (!same(src, back)) throw new Error("copy on R2 doesn't match");
        for (const t of ["papers", "crawl_items"]) { const { error } = await sb.from(t).update({ file_path: s.path }).eq("file_path", old); if (error) throw error; }
        const rm = await sb.storage.from("papers").remove([old]); if (rm.error) console.log(`  (couldn't remove old copy ${old}: ${rm.error.message})`);
        moved++; bytes += src.length; console.log(`moved ${old} (${mb(src.length)})`);
      } catch (e) { failed++; skip.add(old); console.log(`failed ${old}: ${(e as Error).message}`); }
    }
  }
  const { count } = await sb.from("papers").select("id", { count: "exact", head: true }).not("file_path", "is", null).not("file_path", "like", "r2/%");
  console.log(`\nMoved ${moved} files (${mb(bytes)}) to R2. Failed: ${failed}. Papers still on Supabase: ${count ?? "?"}.`);
  if (failed) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
