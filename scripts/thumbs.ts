// Draws the card picture (the top of the first page) for every published paper that has a file, and keeps it on R2 as
// r2/thumbs/<id>.jpg for /api/thumb. Runs on GitHub Actions so the site never spends CPU drawing. Only papers not drawn
// yet (r2/thumbs/manifest.json lists the done ones), within a time budget; the rest next run.
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/thumbs.ts [minutes]
import { d1All } from "../lib/d1";
import { firstPageThumb } from "../lib/crawler/pdfsplit";
import { presign, readFile, sitePost } from "./siteFiles";

const deadline = Date.now() + Number(process.argv[2] || 40) * 60_000;
const MANIFEST = "r2/thumbs/manifest.json";
async function readManifest(): Promise<Record<string, 1>> {
  const l = await sitePost("/api/storage/presign", { path: MANIFEST, get: true }); const j = (await l.json().catch(() => ({}))) as { url?: string };
  if (!j.url) return {}; const r = await fetch(j.url); return r.ok ? ((await r.json().catch(() => ({}))) as Record<string, 1>) : {};
}
async function put(path: string, body: Uint8Array | string, type: string) {
  const s = await presign(path); if (!s) throw new Error("R2 not set up on the site");
  const r = await fetch(s.url, { method: "PUT", body, headers: { "content-type": type } }); if (!r.ok) throw new Error(`R2 upload failed (${r.status})`);
}

(async () => {
  const done = await readManifest();
  type Row = { rid: number; id: string; file_path: string };
  const todo: Row[] = []; let after = 0;
  for (;;) { // a page at a time by rowid: each page reads only its own rows
    const page = await d1All<Row>("SELECT rowid AS rid, id, file_path FROM papers WHERE rowid > ? AND published AND file_path IS NOT NULL ORDER BY rowid LIMIT 1000", [after]);
    for (const r of page) if (!done[r.id]) todo.push(r);
    if (page.length < 1000) break; after = page[page.length - 1].rid;
  }
  console.log(`${Object.keys(done).length} pictures already, ${todo.length} to draw`);
  let n = 0, failed = 0, saved = 0, late = false;
  const queue = todo.reverse(); // newest first: they're the ones students see first
  // several at a time: most of each picture is waiting on downloads and uploads (~2.5 s one by one, ~1,000 a run,
  // so a day's new papers alone could fill a run and older ones waited weeks)
  const worker = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      if (Date.now() > deadline) { late = true; return; }
      try {
        const img = await firstPageThumb(await readFile(null as never, r.file_path), 480, 0.7);
        await put(`r2/thumbs/${r.id}.jpg`, img, "image/jpeg"); done[r.id] = 1; n++;
      } catch (e) { failed++; console.log(`${r.id}: ${(e as Error).message.slice(0, 120)}`); }
      if (n - saved >= 200) { saved = n; await put(MANIFEST, JSON.stringify(done), "application/json").catch(() => {}); }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  if (late) console.log("time's up; the rest next run");
  await put(MANIFEST, JSON.stringify(done), "application/json");
  console.log(`drew ${n} picture(s), ${failed} failed`);
})().catch((e) => { console.error(e); process.exit(1); });
