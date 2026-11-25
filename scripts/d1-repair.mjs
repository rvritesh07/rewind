// Nightly: makes D1 hold exactly the same rows as Supabase, writing only what differs.
// For each table it compares the row keys on both sides, deletes rows Supabase no longer has, and copies rows D1
// is missing (plus their search entries). A normal night writes nothing — the live mirror already keeps D1 current.
// Exits with an error only if the tables still differ afterwards. Needs SUPABASE_SERVICE_ROLE_KEY, wrangler + token.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { D1_HOME, ORDER, pkOf, q, upsert } from "./d1-sql.mjs";

const SUP = "https://eupclkbqfiwuqregmhfa.supabase.co", KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!KEY) throw new Error("missing SUPABASE_SERVICE_ROLE_KEY");
const H = { apikey: KEY, authorization: `Bearer ${KEY}` };
const TABLES = ORDER.filter((t) => t !== "rate_hits" && !D1_HOME.has(t)); // counters aren't worth mirroring; D1-home tables are the original
const dir = mkdtempSync(`${tmpdir()}/d1r-`); let n = 0;
const d1 = (sql) => JSON.parse(execFileSync("wrangler", ["d1", "execute", "rewind-db", "--remote", "--config", "d1/wrangler.toml", "--json", "--command", sql], { maxBuffer: 1 << 28 }).toString())[0].results;
const d1file = (stmts) => { if (!stmts.length) return; const f = `${dir}/${n++}.sql`; writeFileSync(f, stmts.join("\n") + "\n"); execFileSync("wrangler", ["d1", "execute", "rewind-db", "--remote", "--config", "d1/wrangler.toml", "--file", f, "-y"], { stdio: "ignore" }); };
const keyOf = (t, r) => pkOf(t).map((k) => String(r[k])).join("|");
async function supRows(t, select, filter = "") {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${SUP}/rest/v1/${t}?select=${select}${filter}`, { headers: { ...H, range: `${from}-${from + 999}`, "range-unit": "items" } });
    if (!r.ok && r.status !== 206) throw new Error(`${t}: HTTP ${r.status} ${await r.text()}`);
    const page = await r.json(); rows.push(...page); if (page.length < 1000) break;
  }
  return rows;
}
const where = (t, keys) => keys.map((k) => { const v = k.split("|"); return `(${pkOf(t).map((c, i) => `${c} = ${q(v[i])}`).join(" AND ")})`; });

async function diff() {
  const out = {};
  for (const t of TABLES) {
    const pk = pkOf(t);
    const s = new Set((await supRows(t, pk.join(","))).map((r) => keyOf(t, r)));
    const d = new Set(d1(`SELECT ${pk.join(",")} FROM ${t}`).map((r) => keyOf(t, r)));
    out[t] = { extra: [...d].filter((k) => !s.has(k)), missing: [...s].filter((k) => !d.has(k)), sup: s.size, d1: d.size };
  }
  return out;
}

const before = await diff(); let changed = 0;
// 1) rows Supabase no longer has: children first
for (const t of [...TABLES].reverse()) {
  const { extra } = before[t]; if (!extra.length) continue;
  console.log(`${t}: removing ${extra.length} row(s) Supabase no longer has`); changed += extra.length;
  const stmts = [];
  for (let i = 0; i < extra.length; i += 100) {
    const w = where(t, extra.slice(i, i + 100)).join(" OR ");
    if (t === "papers") stmts.push(`DELETE FROM paper_fts WHERE ${w};`);
    stmts.push(`DELETE FROM ${t} WHERE ${w};`);
  }
  d1file(stmts);
}
// 2) rows D1 is missing: parents first
for (const t of TABLES) {
  const { missing } = before[t]; if (!missing.length) continue;
  console.log(`${t}: copying ${missing.length} missing row(s)`); changed += missing.length;
  const pk = pkOf(t); let rows = [];
  if (pk.length === 1) for (let i = 0; i < missing.length; i += 100) rows.push(...await supRows(t, "*", `&${pk[0]}=in.(${missing.slice(i, i + 100).map((k) => `"${k}"`).join(",")})`));
  else { const want = new Set(missing); rows = (await supRows(t, "*")).filter((r) => want.has(keyOf(t, r))); }
  const stmts = rows.map((r) => upsert(t, r));
  if (t === "papers") for (let i = 0; i < missing.length; i += 100) {
    const ids = missing.slice(i, i + 100).map(q).join(",");
    stmts.push(`DELETE FROM paper_fts WHERE id IN (${ids});`, `INSERT INTO paper_fts (id, search) SELECT id, search FROM paper_catalog WHERE published AND id IN (${ids});`);
  }
  for (let i = 0; i < stmts.length; i += 200) d1file(stmts.slice(i, i + 200));
}
// 3) check
const after = changed ? await diff() : before; let bad = 0;
for (const t of TABLES) { const a = after[t]; const ok = !a.extra.length && !a.missing.length; if (!ok) bad++; console.log(`${t.padEnd(16)} Supabase ${String(a.sup).padStart(6)}   D1 ${String(a.d1).padStart(6)}   ${ok ? "OK" : `still ${a.extra.length} extra / ${a.missing.length} missing`}`); }
console.log(changed ? `Repaired ${changed} row(s).` : "Nothing to repair.");
if (bad) { console.error(`${bad} table(s) still differ`); process.exit(1); }
