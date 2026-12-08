// Turns the AISHE college directory (dashboard.aishe.gov.in → Higher Education Directory → Colleges → Excel) into
// data/colleges.csv for the source finder's colleges mode (scripts/find-sources.ts colleges). Keeps only colleges
// that list a website. Run again when a newer export is downloaded:
//   npx tsx scripts/colleges-csv.ts ~/Downloads/<export>.xlsx [more exports…]
import readXlsxFile from "read-excel-file/node";
import { writeFileSync } from "node:fs";
import { csvField } from "../lib/crawler/findSource";

const files = process.argv.slice(2);
if (!files.length) { console.error("Give the AISHE Excel file(s)."); process.exit(1); }
const out = new Map<string, string[]>(); // by website: two campuses on one site are one place to look
(async () => {
for (const f of files) {
  const rows = (await readXlsxFile(f)).map((r) => r.map((c) => String(c ?? "").trim()));
  const head = rows.findIndex((r) => r.some((c) => /aishe\s*code/i.test(c)));
  if (head < 0) { console.error(`${f}: no "AISHE Code" column`); process.exit(1); }
  const col = (re: RegExp) => rows[head].findIndex((c) => re.test(c));
  const [code, name, uni, web] = [col(/aishe\s*code/i), col(/^(college|institution)?\s*name$/i), col(/^(affiliated\s*)?university\s*name$/i), col(/web/i)];
  if ([name, uni, web].includes(-1)) { console.error(`${f}: columns not found in ${rows[head].join(" | ")}`); process.exit(1); }
  for (const r of rows.slice(head + 1)) {
    const site = r[web].replace(/\s+/g, "").replace(/\/+$/, "");
    // AISHE fills the column with junk too ("NA", "nil", an email address)
    if (!/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(site) || site.includes("@")) continue;
    const key = site.toLowerCase().replace(/^https?:\/\/(www\.)?/, "");
    if (!out.has(key)) out.set(key, [r[code], r[name], r[uni], site]);
  }
}
writeFileSync("data/colleges.csv", ["aishe,name,university,website", ...[...out.values()].map((r) => r.map(csvField).join(","))].join("\n") + "\n");
console.log(`data/colleges.csv: ${out.size} colleges with a website`);
})();
