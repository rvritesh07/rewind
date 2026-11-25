// Shrinks stored paper PDFs with Ghostscript to save free storage space. Runs on GitHub Actions (free).
//   NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/compress.ts [minutes]
// A file is replaced only when the smaller copy opens, has the same number of pages and saves at least 15%.
// Every paper is tried once (papers.compressed_at), so new uploads are picked up on the next run.
import { createClient } from "@supabase/supabase-js";
import { coreClient } from "../lib/coreDb";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getDocumentProxy } from "unpdf";
import { readFile, writeFile } from "./siteFiles";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }
// catalogue and paper tables are on Cloudflare D1 now (lib/coreDb); files, sign-in and the rest still via Supabase
const sb = coreClient(null, createClient(url, key, { auth: { persistSession: false } }));
const deadline = Date.now() + Number(process.argv[2] || 20) * 60_000;
const mb = (n: number) => `${(n / 1048576).toFixed(2)} MB`;

async function pages(buf: Uint8Array) { const d = await getDocumentProxy(new Uint8Array(buf)); return d.numPages; }

const run = promisify(execFile);
export async function shrink(input: Uint8Array): Promise<Uint8Array> {
  const dir = mkdtempSync(join(tmpdir(), "rw-")); const a = join(dir, "in.pdf"), b = join(dir, "out.pdf");
  try {
    writeFileSync(a, input);
    // 150 dpi greyscale-friendly settings: sharp enough to read and print a question paper.
    await run("gs", ["-q", "-dNOPAUSE", "-dBATCH", "-dSAFER", "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.5", "-dPDFSETTINGS=/ebook",
      "-dDetectDuplicateImages=true", "-dCompressFonts=true", "-dSubsetFonts=true",
      "-dColorImageResolution=150", "-dGrayImageResolution=150", "-dMonoImageResolution=300",
      "-dDownsampleColorImages=true", "-dDownsampleGrayImages=true", "-dDownsampleMonoImages=true",
      `-sOutputFile=${b}`, a], { timeout: 180_000, maxBuffer: 1 << 20 });
    return new Uint8Array(readFileSync(b));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// Three files at a time (the GitHub runner has 4 cores); each worker takes the next untried paper, biggest first.
async function main() {
  let before = 0, after = 0, done = 0, kept = 0, failed = 0;
  const queue: Array<{ id: string; file_path: string | null; file_size: number | null }> = []; const taken = new Set<string>(); let empty = false;
  const next = async () => {
    if (!queue.length && !empty) {
      const { data: rows, error } = await sb.from("papers").select("id,file_path,file_size").not("file_path", "is", null).is("compressed_at", null).order("file_size", { ascending: false, nullsFirst: false }).limit(30);
      if (error) throw error;
      for (const r of rows || []) if (!taken.has(r.id)) { taken.add(r.id); queue.push(r); }
      if (!queue.length) empty = true;
    }
    return queue.shift();
  };
  let fetching: Promise<unknown> = Promise.resolve();
  const take = () => { const t = fetching.then(next); fetching = t.catch(() => {}); return t; };
  const worker = async () => {
    while (Date.now() < deadline) {
      const p = await take(); if (!p) break;
      const mark = (patch: Record<string, unknown> = {}) => sb.from("papers").update({ compressed_at: new Date().toISOString(), ...patch }).eq("id", p.id);
      try {
        const src = await readFile(sb, p.file_path!);
        const out = await shrink(src);
        const ok = out.length > 1000 && out.length < src.length * 0.85 && out[0] === 0x25 && out[1] === 0x50 && (await pages(out)) === (await pages(src));
        if (!ok) { kept++; await mark(); console.log(`kept   ${p.file_path} (${mb(src.length)})`); continue; }
        await writeFile(sb, p.file_path!, out);
        await mark({ file_size: out.length });
        before += src.length; after += out.length; done++;
        console.log(`shrunk ${p.file_path}: ${mb(src.length)} → ${mb(out.length)}`);
      } catch (e) { failed++; await mark(); console.log(`failed ${p.file_path}: ${(e as Error).message}`); }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  console.log(`\nShrunk ${done} PDFs: ${mb(before)} → ${mb(after)} (saved ${mb(before - after)}). Already small: ${kept}. Failed: ${failed}.`);
}
if (process.argv[1]?.endsWith("compress.ts")) main().catch((e) => { console.error(e); process.exit(1); });
