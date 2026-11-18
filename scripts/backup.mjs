// Full backup of everything Rewind keeps in Supabase: every table (all rows), the database design (tables, views,
// functions, rules), sign-in accounts, and the files in Supabase storage. Run by .github/workflows/backup.yml;
// the result is a private workflow download. Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
import { mkdirSync, writeFileSync } from "node:fs";
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) throw new Error("missing env");
const H = { apikey: KEY, authorization: `Bearer ${KEY}` };
const out = process.argv[2] || "backup"; mkdirSync(`${out}/tables`, { recursive: true }); mkdirSync(`${out}/storage`, { recursive: true });
const TABLES = ["categories", "bodies", "programs", "subjects", "papers", "exam_notes", "crawl_sources", "crawl_items", "paper_requests", "saved_papers", "admins", "search_log", "rate_hits"];
const summary = {};
for (const t of TABLES) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${URL_}/rest/v1/${t}?select=*`, { headers: { ...H, range: `${from}-${from + 999}`, "range-unit": "items", prefer: "count=exact" } });
    if (!r.ok && r.status !== 206) throw new Error(`${t}: HTTP ${r.status} ${await r.text()}`);
    const page = await r.json(); rows.push(...page); if (page.length < 1000) break;
  }
  writeFileSync(`${out}/tables/${t}.json`, JSON.stringify(rows));
  summary[t] = rows.length; console.log(t, rows.length);
}
for (const fn of ["backup_schema", "backup_auth_users"]) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { ...H, "content-type": "application/json" }, body: "{}" });
  if (!r.ok) throw new Error(`${fn}: HTTP ${r.status} ${await r.text()}`);
  const j = await r.json(); writeFileSync(`${out}/${fn === "backup_schema" ? "schema" : "auth_users"}.json`, JSON.stringify(j, null, 1));
  summary[fn] = fn === "backup_auth_users" ? j.length : "ok";
}
// files in Supabase storage (the big PDFs already live on Cloudflare R2 and are not touched)
const buckets = await (await fetch(`${URL_}/storage/v1/bucket`, { headers: H })).json();
let files = 0;
async function walk(bucket, prefix) {
  const r = await fetch(`${URL_}/storage/v1/object/list/${bucket}`, { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify({ prefix, limit: 1000, offset: 0 }) });
  for (const o of await r.json()) {
    const path = prefix ? `${prefix}/${o.name}` : o.name;
    if (!o.id) { await walk(bucket, path); continue; }
    const f = await fetch(`${URL_}/storage/v1/object/${bucket}/${path}`, { headers: H }); if (!f.ok) continue;
    const dest = `${out}/storage/${bucket}/${path}`; mkdirSync(dest.slice(0, dest.lastIndexOf("/")), { recursive: true });
    writeFileSync(dest, Buffer.from(await f.arrayBuffer())); files++;
  }
}
for (const b of buckets) await walk(b.id, "");
summary.storage_files = files; summary.taken_at = new Date().toISOString();
writeFileSync(`${out}/summary.json`, JSON.stringify(summary, null, 1)); console.log(summary);
