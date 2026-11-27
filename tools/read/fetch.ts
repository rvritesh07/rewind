// Downloads paper PDFs for the reading jobs: npx tsx tools/read/fetch.ts <dir> <id>=<file_path> ...
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { readFile } from "../../scripts/siteFiles";
const [dir, ...pairs] = process.argv.slice(2);
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
mkdirSync(dir, { recursive: true });
(async () => {
  for (const p of pairs) {
    const [id, path] = p.split("=");
    try { const b = await readFile(sb, path); writeFileSync(`${dir}/${id}.pdf`, b); console.log("got", id, b.length); }
    catch (e) { console.log("failed", id, (e as Error).message); }
  }
})();
// run 2026-11-27T18:51:55Z
