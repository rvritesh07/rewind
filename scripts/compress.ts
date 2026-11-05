// Shrinks stored paper PDFs with Ghostscript to save free storage space. Runs on GitHub Actions (free).
//   NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/compress.ts [minutes]
// A file is replaced only when the smaller copy opens, has the same number of pages and saves at least 15%.
// Every paper is tried once (papers.compressed_at), so new uploads are picked up on the next run.
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getDocumentProxy } from "unpdf";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });
const BUCKET = "papers";
const deadline = Date.now() + Number(process.argv[2] || 20) * 60_000;
const mb = (n: number) => `${(n / 1048576).toFixed(2)} MB`;

async function pages(buf: Uint8Array) { const d = await getDocumentProxy(new Uint8Array(buf)); return d.numPages; }

export function shrink(input: Uint8Array): Uint8Array {
  const dir = mkdtempSync(join(tmpdir(), "rw-")); const a = join(dir, "in.pdf"), b = join(dir, "out.pdf");
  try {
    writeFileSync(a, input);
    // 150 dpi greyscale-friendly settings: sharp enough to read and print a question paper.
    execFileSync("gs", ["-q", "-dNOPAUSE", "-dBATCH", "-dSAFER", "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.5", "-dPDFSETTINGS=/ebook",
      "-dDetectDuplicateImages=true", "-dCompressFonts=true", "-dSubsetFonts=true",
      "-dColorImageResolution=150", "-dGrayImageResolution=150", "-dMonoImageResolution=300",
      "-dDownsampleColorImages=true", "-dDownsampleGrayImages=true", "-dDownsampleMonoImages=true",
      `-sOutputFile=${b}`, a], { timeout: 120_000, stdio: "ignore" });
    return new Uint8Array(readFileSync(b));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

async function main() {
  let before = 0, after = 0, done = 0, kept = 0, failed = 0;
  while (Date.now() < deadline) {
    const { data: rows, error } = await sb.from("papers").select("id,file_path,file_size").not("file_path", "is", null).is("compressed_at", null).order("file_size", { ascending: false, nullsFirst: false }).limit(20);
    if (error) throw error; if (!rows?.length) break;
    for (const p of rows) {
      if (Date.now() > deadline) break;
      const mark = (patch: Record<string, unknown> = {}) => sb.from("papers").update({ compressed_at: new Date().toISOString(), ...patch }).eq("id", p.id);
      try {
        const dl = await sb.storage.from(BUCKET).download(p.file_path!);
        if (dl.error) throw dl.error;
        const src = new Uint8Array(await dl.data.arrayBuffer());
        const out = shrink(src);
        const ok = out.length > 1000 && out.length < src.length * 0.85 && out[0] === 0x25 && out[1] === 0x50 && (await pages(out)) === (await pages(src));
        if (!ok) { kept++; await mark(); console.log(`kept   ${p.file_path} (${mb(src.length)})`); continue; }
        const up = await sb.storage.from(BUCKET).update(p.file_path!, out, { contentType: "application/pdf", upsert: true, cacheControl: "31536000" });
        if (up.error) throw up.error;
        await mark({ file_size: out.length });
        before += src.length; after += out.length; done++;
        console.log(`shrunk ${p.file_path}: ${mb(src.length)} → ${mb(out.length)}`);
      } catch (e) { failed++; await mark(); console.log(`failed ${p.file_path}: ${(e as Error).message}`); }
    }
  }
  console.log(`\nShrunk ${done} PDFs: ${mb(before)} → ${mb(after)} (saved ${mb(before - after)}). Already small: ${kept}. Failed: ${failed}.`);
}
if (process.argv[1]?.endsWith("compress.ts")) main().catch((e) => { console.error(e); process.exit(1); });
