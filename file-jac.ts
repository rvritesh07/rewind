// One-time: files the checked JAC papers — typed.json (retyped, with their cut-out pictures) and scans.json (genuine booklets).
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { coreClient } from "../lib/coreDb";
import { d1Run } from "../lib/d1";
import { savePaperFile, deletePaperFiles } from "../lib/paperFiles";
import { saveFigure } from "../lib/r2";
import { scoreContent } from "../lib/rebuild/parse";
import { checkPrint, rememberPrint } from "../lib/prints";
import { loadCatalog } from "../lib/crawler/run";
import type { Figure, PaperContent } from "../lib/rebuild/types";
type Row = { cls: string; subject: string; year: number; variant: string; language: string; url: string; key?: string; c?: PaperContent; file?: string; sha?: string };
const N = Number(process.argv[2] || 0); // N = only the first N of each list (a trial)
const sb = coreClient(null), read = (f: string) => JSON.parse(readFileSync(`files/${f}`, "utf8")) as Row[];
async function main() {
  const { data: body } = await sb.from("bodies").select("id").eq("short_name", "JAC").single();
  const { programs, subjects } = await loadCatalog(sb, [body!.id]);
  const find = (r: Row) => { const s = subjects.filter((x) => x.name === r.subject && programs.find((p) => p.id === x.program_id)?.name === r.cls); if (s.length !== 1) throw new Error(`${r.cls} ${r.subject}: ${s.length} subjects`); return s[0].id; };
  const rows = [...(N ? read("typed.json").slice(0, N) : read("typed.json")), ...(N ? read("scans.json").slice(0, N) : read("scans.json"))];
  let done = 0, there = 0, bad = 0;
  for (const r of rows) try {
    const base = { subject_id: find(r), year: r.year, variant: r.variant, language: r.language, source_url: r.url, origin: "third_party", verified: false, published: true };
    const { data: old } = await sb.from("papers").select("id").eq("subject_id", base.subject_id).eq("year", r.year).eq("variant", r.variant).eq("language", r.language).maybeSingle();
    const name = `${r.cls} ${r.subject} ${r.year} ${r.variant}`; if (old) { there++; console.log(`already there: ${name}`); continue; }
    if (r.c) {
      const save = async (f?: Figure[]) => { for (const x of f || []) { const b = readFileSync(`files/figs/${x.src}`); x.src = await saveFigure(`${r.year}/${createHash("sha1").update(b).digest("hex")}.webp`, b, "image/webp"); } };
      for (const s of r.c.sections) for (const q of s.questions) { await save(q.figures); await save(q.alt?.figures); for (const p of [...(q.parts || []), ...(q.alt?.parts || [])]) await save(p.figures); }
      r.c.source = { name: new URL(r.url).hostname.replace(/^www\./, ""), url: r.url }; scoreContent(r.c);
      const { data, error: e } = await sb.from("papers").insert({ ...base, content: r.c }).select("id").single(); if (e) throw new Error(e.message);
      console.log(`typed: ${name} /paper/${data.id}`);
    } else {
      const b = new Uint8Array(existsSync(`files/pdf/${r.file}`) ? readFileSync(`files/pdf/${r.file}`) : []);
      if (createHash("sha256").update(b).digest("hex") !== r.sha) throw new Error("not the copy that was checked");
      const print = await checkPrint(b).catch(() => null); if (print?.same) { there++; console.log(`same file already on the site: ${name} /paper/${print.same}`); continue; }
      const file_path = await savePaperFile(sb, `auto/jac/${r.year}/${r.file}`, b);
      const { data, error: e } = await sb.from("papers").insert({ ...base, file_path, file_size: b.length }).select("id").single();
      if (e) { await deletePaperFiles(sb, [file_path]); throw new Error(e.message); }
      if (print) await rememberPrint(data.id, print);
      console.log(`scan: ${name} /paper/${data.id}`);
    }
    done++;
  } catch (e) { bad++; console.log(`ERROR ${r.key || r.file}: ${(e as Error).message}`); }
  console.log(`${done} filed, ${there} already there, ${bad} errors`);
  if (done) await d1Run("INSERT INTO d1_meta (k, v) VALUES ('release', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", [String(Date.now())]);
}
main().catch((e) => { console.error(e); process.exit(1); });
