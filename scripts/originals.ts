// Retyped papers: show the original instead when it carries no other website's mark. The retype stays with the paper
// (content), only content.show changes: "original" → the paper page shows the original PDF or its clean pages first;
// "retype" → the retype stays in front, with "View original" when there is one. content.marks says what was found.
//   - an original PDF with text: its text is checked (lib/rebuild/thirdParty)
//   - a scanned PDF, or only the clean page pictures (content.scan): the AI looks at the first page for a watermark,
//     another website's name, logo or address. If it can't answer, nothing changes (the retype stays).
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/originals.ts [--dry]
import { writeFileSync } from "node:fs";
import { d1All, d1One, d1Run } from "../lib/d1";
import { pdfLines } from "../lib/rebuild/extract";
import { firstPageThumb } from "../lib/crawler/pdfsplit";
import { thirdPartyMarks } from "../lib/rebuild/thirdParty";
import { readFile, SITE } from "./siteFiles";

async function main() {
  const DRY = process.argv.includes("--dry");
  const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
  type Row = { id: string; file_path: string | null; show: string | null; scan0: string | null };

  const PROMPT = `This is the first page of an Indian exam question paper. Is there any mark of a website or company other than the
  exam's own board / university / commission on it: a watermark, a logo, a website address, a "downloaded from" line, a
  Telegram/WhatsApp/YouTube handle, a coaching institute's name? The exam body's own name, logo, seal or website does not count.
  Reply with ONLY JSON: {"other": true or false, "what": "what you saw, a few words"}`;

  async function aiLooks(jpeg: Uint8Array): Promise<{ other: boolean; what: string } | null> {
    for (let i = 0; i < 2; i++) {
      try {
        const r = await fetch(`${API}/ai/read`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": (process.env.DATA_SYNC_KEY || "").trim() },
          body: JSON.stringify({ prompt: PROMPT, images: [{ mime: "image/jpeg", data: Buffer.from(jpeg).toString("base64") }], max_tokens: 200 }) });
        const j = (await r.json().catch(() => ({}))) as { text?: string };
        const a = j.text?.indexOf("{") ?? -1, b = j.text?.lastIndexOf("}") ?? -1;
        if (r.ok && a >= 0 && b > a) { const o = JSON.parse(j.text!.slice(a, b + 1)); if (typeof o.other === "boolean") return { other: o.other, what: String(o.what || "").slice(0, 120) }; } // only a clear yes/no counts
      } catch { /* try once more */ }
    }
    return null;
  }

  // control: papers from a coaching site (waiting in the Inbox) must come out marked, or the check can't be trusted
  const control = await d1All<{ id: string; file_path: string | null; url: string }>("SELECT id, file_path, url FROM crawl_items WHERE (url LIKE '%collegedekho%' OR url LIKE '%selfstudys%' OR url LIKE '%jagranjosh%') AND url LIKE '%.pdf%' LIMIT 4").catch(() => []);
  let caught = 0;
  for (const c of control) {
    try {
      const pdf = c.file_path?.startsWith("r2/") ? await readFile(null, c.file_path) : new Uint8Array(await (await fetch(c.url, { signal: AbortSignal.timeout(30_000) })).arrayBuffer());
      const { lines } = await pdfLines(pdf); const text = lines.map((l) => l.text).join("\n");
      const t = text.replace(/\s/g, "").length > 400 ? thirdPartyMarks(text) : null;
      const a = await aiLooks(await firstPageThumb(pdf, 1200));
      console.log(`control ${c.id}: text ${t ? JSON.stringify(t) : "(scan)"} · ai ${a ? `${a.other} (${a.what})` : "no answer"}`);
      if ((t && t.length) || a?.other) caught++;
    } catch (e) { console.warn("control", c.id, (e as Error).message); }
  }
  console.log(`control: ${caught} of ${control.length} coaching-site papers caught (they may be the boards' own files, unmarked)`);
  // a page that certainly has a mark: a real paper's first page with a coaching site's watermark and footer stamped on.
  // If the AI doesn't see that, its "clean" answers mean nothing: stop without changing anything.
  const sharp = (await import("sharp")).default;
  const sample = await d1One<{ file_path: string }>("SELECT file_path FROM papers WHERE published AND content IS NOT NULL AND file_path LIKE 'r2/%' LIMIT 1");
  if (sample) {
    const page = await firstPageThumb(await readFile(null, sample.file_path), 1200); const m = await sharp(page).metadata(); const W = m.width || 1200, H = m.height || 1600;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><text x="50%" y="50%" font-size="${Math.round(W / 11)}" fill="rgba(120,120,120,0.45)" text-anchor="middle" font-family="sans-serif" transform="rotate(-35 ${W / 2} ${H / 2})">studyhub-papers.com</text><text x="50%" y="${H - 30}" font-size="${Math.round(W / 40)}" fill="#333" text-anchor="middle" font-family="sans-serif">Downloaded from www.studyhub-papers.com · Join our Telegram for more papers</text></svg>`;
    const marked = await sharp(page).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 80 }).toBuffer();
    const t = await aiLooks(marked); console.log(`control (stamped page): ai ${t ? `${t.other} (${t.what})` : "no answer"}`);
    if (!t?.other) { console.error("the AI didn't see a stamped watermark: its answers can't be trusted, nothing is changed"); process.exit(1); }
  }
  const rows = await d1All<Row>(`SELECT id, file_path, json_extract(content, '$.show') AS show, json_extract(content, '$.scan[0].src') AS scan0
    FROM papers WHERE published AND content IS NOT NULL AND (file_path LIKE 'r2/%' OR json_extract(content, '$.scan[0].src') IS NOT NULL)
      AND (source_id IS NULL OR source_id NOT IN (SELECT id FROM crawl_sources WHERE ignore_robots = 1))`); // scans posted with their owner's permission (UP Board) stay one tap away, mark and all
  console.log(`${rows.length} retyped papers have an original to check`);
  const report: object[] = []; let shown = 0, kept = 0, unsure = 0;
  for (const p of rows) {
    if (p.show) continue; // decided before (or by an admin)
    let marks: string[] | null = null, how = "", seen = "";
    try {
      if (p.file_path?.startsWith("r2/")) {
        const pdf = await readFile(null, p.file_path);
        const { lines } = await pdfLines(pdf); const text = lines.map((l) => l.text).join("\n");
        if (text.replace(/\s/g, "").length > 400) { marks = thirdPartyMarks(text); how = "text"; }
        else { const a = await aiLooks(await firstPageThumb(pdf, 1200)); if (a) { marks = a.other ? [a.what || "a mark"] : []; how = "ai"; seen = a.what; } }
      } else if (p.scan0) {
        const r = await fetch(`${SITE}${p.scan0}`, { headers: { "x-site-check": "1" } });
        if (r.ok) { const a = await aiLooks(new Uint8Array(await r.arrayBuffer())); if (a) { marks = a.other ? [a.what || "a mark"] : []; how = "ai (clean pages)"; seen = a.what; } }
      }
    } catch (e) { console.warn(p.id, (e as Error).message); }
    if (!marks) { unsure++; report.push({ id: p.id, result: "unsure" }); continue; }
    const show = marks.length ? "retype" : "original"; show === "original" ? shown++ : kept++;
    report.push({ id: p.id, how, show, marks, seen });
    console.log(`${p.id} ${how}: ${show}${marks.length ? ` (${marks.join(", ")})` : ""}${seen ? ` · saw: ${seen}` : ""}`);
    if (!DRY) await d1Run("UPDATE papers SET content = json_set(content, '$.show', ?, '$.marks', json(?)) WHERE id = ?", [show, JSON.stringify(marks), p.id]);
  }
  writeFileSync("originals-report.json", JSON.stringify(report, null, 1));
  console.log(`done: ${shown} show the original, ${kept} keep the retype (another site's mark), ${unsure} couldn't be checked${DRY ? " (dry run: nothing changed)" : ""}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
