// A small supabase-js look-alike that runs on Cloudflare D1 (SQLite) through the data service's /q endpoint, so code
// written as sb.from("papers").select("*").eq(...) works unchanged on D1. Covers what Rewind uses: select (plain
// columns, count / head), eq · neq · gt · gte · lt · lte · like · ilike · in · is · not · or · filter (incl. JSON paths
// like content->quality->>note) · match, order, limit, range, single / maybeSingle, insert / update / upsert / delete
// (+ .select() to return rows). Values come back like Postgres gives them: true/false and parsed JSON.
// Writes to tables in the site's search keep the search index current (the data service does that per row).

export type DbResult<T = any> = { data: T | null; error: { message: string; code?: string } | null; count?: number | null }; // eslint-disable-line @typescript-eslint/no-explicit-any
type Stmt = { sql: string; params?: unknown[] };
export type Runner = (stmts: Stmt[], touch?: { table: string; id: string }[]) => Promise<Record<string, unknown>[][]>;
/** After a write: what changed (rows as now; before = the same rows before an update / delete). Used for the
 *  activity log and notifications that database triggers used to do. */
export type WriteEvent = { table: string; act: "insert" | "update" | "upsert" | "delete"; rows: Record<string, unknown>[]; before: Record<string, unknown>[] };
export type Hooks = { wantsBefore?: (table: string) => boolean; after?: (e: WriteEvent) => Promise<void> };

const BOOLS = new Set(["memory_based", "has_solutions", "published", "has_content", "verified", "active", "auto_publish", "auto_create_subjects", "enabled", "ignore_robots"]);
const JSONS = new Set(["suggested", "content", "program_rules", "variant_rules", "subject_rules", "adapter_state", "audience"]);
// primary keys; a missing text id is made here (Postgres made it with gen_random_uuid)
const PK: Record<string, string[]> = { saved_papers: ["user_id", "paper_id"], admins: ["user_id"], rate_hits: ["key", "bucket"], team: ["email"] };
const NO_UUID = new Set(["saved_papers", "admins", "rate_hits", "search_log", "categories", "team", "team_log"]);
// rows of these tables feed the search index
const INDEXED = new Set(["papers", "subjects", "programs", "bodies", "categories"]);
const COL = /^[a-z_][a-z0-9_]*$/;

const toDb = (v: unknown) => v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v !== null && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v instanceof Date ? v.toISOString() : v;
export function fromDb(r: Record<string, unknown>) {
  for (const k of Object.keys(r)) {
    const v = r[k]; if (v === null || v === undefined) continue;
    if (BOOLS.has(k)) r[k] = !!v;
    else if (JSONS.has(k) && typeof v === "string") { try { r[k] = JSON.parse(v); } catch { /* keep text */ } }
  }
  return r;
}
/** content->quality->>note  →  json_extract(content, '$.quality.note') */
function colExpr(c: string) {
  const m = c.match(/^([a-z_][a-z0-9_]*)((?:->>?[a-z0-9_]+)+)$/i);
  if (!m) { if (!COL.test(c)) throw new Error(`bad column: ${c}`); return c; }
  const path = m[2].split(/->>?/).filter(Boolean); if (!path.every((p) => /^[a-z0-9_]+$/i.test(p))) throw new Error(`bad column: ${c}`);
  return `json_extract(${m[1]}, '$.${path.join(".")}')`;
}
const likeVal = (v: unknown) => String(v).replace(/\*/g, "%");

type Cond = { sql: string; params: unknown[] };
function cond(col: string, op: string, val: unknown, neg = false): Cond {
  const c = colExpr(col); const N = neg ? "NOT " : "";
  switch (op) {
    case "eq": return val === null ? { sql: `${c} IS ${neg ? "NOT " : ""}NULL`, params: [] } : { sql: `${N}(${c} = ?)`, params: [toDb(val)] };
    case "neq": return { sql: `${N}(${c} <> ?)`, params: [toDb(val)] };
    case "gt": return { sql: `${N}(${c} > ?)`, params: [toDb(val)] };
    case "gte": return { sql: `${N}(${c} >= ?)`, params: [toDb(val)] };
    case "lt": return { sql: `${N}(${c} < ?)`, params: [toDb(val)] };
    case "lte": return { sql: `${N}(${c} <= ?)`, params: [toDb(val)] };
    case "like": return { sql: `${N}(${c} LIKE ? ESCAPE '\\')`, params: [likeVal(val)] }; // SQLite LIKE is case-insensitive for ASCII
    case "ilike": return { sql: `${N}(lower(${c}) LIKE lower(?) ESCAPE '\\')`, params: [likeVal(val)] };
    case "is": {
      const v = val === "null" ? null : val === "true" ? true : val === "false" ? false : val;
      return v === null ? { sql: `${c} IS ${neg ? "NOT " : ""}NULL`, params: [] } : { sql: `${N}(${c} = ?)`, params: [toDb(v)] };
    }
    case "in": {
      let arr = val as unknown[]; if (typeof val === "string") arr = val.replace(/^\(|\)$/g, "").split(",").map((x) => x.trim().replace(/^"|"$/g, ""));
      if (!arr.length) return { sql: neg ? "1" : "0", params: [] };
      // D1 allows 100 bound values per statement: long lists go in as one JSON value
      if (arr.length > 30) return { sql: `${c} ${neg ? "NOT " : ""}IN (SELECT value FROM json_each(?))`, params: [JSON.stringify(arr.map(toDb))] };
      return { sql: `${c} ${neg ? "NOT " : ""}IN (${arr.map(() => "?").join(",")})`, params: arr.map(toDb) };
    }
    default: throw new Error(`unsupported filter: ${op}`);
  }
}
/** PostgREST or(): "reason.is.null,reason.not.like.\"Waiting: AI*\"" */
function orCond(expr: string): Cond {
  const parts: string[] = []; let cur = "", q = false, depth = 0;
  for (const ch of expr) { if (ch === '"') q = !q; if (!q && ch === "(") depth++; if (!q && ch === ")") depth--; if (ch === "," && !q && !depth) { parts.push(cur); cur = ""; } else cur += ch; }
  if (cur) parts.push(cur);
  const cs = parts.map((p) => {
    const m = p.match(/^([^.]+)\.(not\.)?([a-z]+)\.(.*)$/s); if (!m) throw new Error(`unsupported or(): ${p}`);
    let v: unknown = m[4].replace(/^"|"$/g, ""); if (m[3] === "in") v = String(v);
    return cond(m[1], m[3], v, !!m[2]);
  });
  return { sql: `(${cs.map((c) => c.sql).join(" OR ")})`, params: cs.flatMap((c) => c.params) };
}

class Q<T = any> implements PromiseLike<DbResult<T>> { // eslint-disable-line @typescript-eslint/no-explicit-any
  private act: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private cols = "*"; private ret = false; private cnt = false; private head = false;
  private vals: Record<string, unknown>[] = []; private onConf?: string; private ignore = false;
  private where: Cond[] = []; private ord: string[] = []; private lim?: number; private off?: number; private one?: "single" | "maybe";
  constructor(private table: string, private run: Runner, private hooks: Hooks = {}) { if (!COL.test(table)) throw new Error("bad table"); }

  select(columns = "*", o?: { count?: "exact" | "planned" | "estimated"; head?: boolean }) {
    if (!/^\s*\*\s*$|^[a-z0-9_,\s]+$/i.test(columns)) throw new Error(`unsupported select: ${columns}`);
    if (this.act !== "select") { this.ret = true; this.cols = columns; return this; }
    this.cols = columns; if (o?.count) this.cnt = true; if (o?.head) this.head = true; return this;
  }
  insert(v: unknown, o?: { count?: string }) { this.act = "insert"; this.vals = (Array.isArray(v) ? v : [v]) as Record<string, unknown>[]; if (o?.count) this.cnt = true; return this; }
  upsert(v: unknown, o?: { onConflict?: string; ignoreDuplicates?: boolean; count?: string }) { this.act = "upsert"; this.vals = (Array.isArray(v) ? v : [v]) as Record<string, unknown>[]; this.onConf = o?.onConflict; this.ignore = !!o?.ignoreDuplicates; return this; }
  update(v: unknown, o?: { count?: string }) { this.act = "update"; this.vals = [v as Record<string, unknown>]; if (o?.count) this.cnt = true; return this; }
  delete(o?: { count?: string }) { this.act = "delete"; if (o?.count) this.cnt = true; return this; }

  private w(c: Cond) { this.where.push(c); return this; }
  eq(c: string, v: unknown) { return this.w(cond(c, "eq", v)); }
  neq(c: string, v: unknown) { return this.w(cond(c, "neq", v)); }
  gt(c: string, v: unknown) { return this.w(cond(c, "gt", v)); }
  gte(c: string, v: unknown) { return this.w(cond(c, "gte", v)); }
  lt(c: string, v: unknown) { return this.w(cond(c, "lt", v)); }
  lte(c: string, v: unknown) { return this.w(cond(c, "lte", v)); }
  like(c: string, v: string) { return this.w(cond(c, "like", v)); }
  ilike(c: string, v: string) { return this.w(cond(c, "ilike", v)); }
  in(c: string, v: readonly unknown[]) { return this.w(cond(c, "in", [...v])); }
  is(c: string, v: unknown) { return this.w(cond(c, "is", v)); }
  not(c: string, op: string, v: unknown) { return this.w(cond(c, op, v, true)); }
  or(expr: string) { return this.w(orCond(expr)); }
  filter(c: string, op: string, v: unknown) { const neg = op.startsWith("not."); return this.w(cond(c, neg ? op.slice(4) : op, v, neg)); }
  match(o: Record<string, unknown>) { for (const [k, v] of Object.entries(o)) this.eq(k, v); return this; }
  order(c: string, o?: { ascending?: boolean; nullsFirst?: boolean }) {
    const e = colExpr(c); const asc = o?.ascending ?? true; const nf = o?.nullsFirst ?? !asc; // Postgres: NULLs last when ascending
    this.ord.push(`${e} ${asc ? "ASC" : "DESC"} NULLS ${nf ? "FIRST" : "LAST"}`); return this;
  }
  limit(n: number) { this.lim = n; return this; }
  range(a: number, b: number) { this.off = a; this.lim = b - a + 1; return this; }
  single() { this.one = "single"; return this as unknown as Q<T extends (infer U)[] ? U : T>; }
  maybeSingle() { this.one = "maybe"; return this as unknown as Q<T extends (infer U)[] ? U : T>; }
  then<A = DbResult<T>, B = never>(ok?: ((v: DbResult<T>) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.exec().then(ok, bad);
  }

  private whereSql() { return this.where.length ? ` WHERE ${this.where.map((c) => c.sql).join(" AND ")}` : ""; }
  private whereParams() { return this.where.flatMap((c) => c.params); }
  private pk() { return PK[this.table] || ["id"]; }

  private async exec(): Promise<DbResult<T>> {
    try {
      const t = this.table; let rows: Record<string, unknown>[] = []; let count: number | null = null;
      let full: Record<string, unknown>[] = [], before: Record<string, unknown>[] = [];
      const wantBefore = (this.act === "update" || this.act === "delete") && (this.hooks.wantsBefore?.(t) ?? false);
      if (wantBefore) before = ((await this.run([{ sql: `SELECT * FROM ${t}${this.whereSql()}`, params: this.whereParams() }]))[0] || []).map((x) => fromDb({ ...x }));
      const cols = this.cols.trim() === "*" ? "*" : this.cols.split(",").map((c) => c.trim()).filter(Boolean).map((c) => { if (!COL.test(c)) throw new Error(`bad column: ${c}`); return c; }).join(", ");
      const touch: { table: string; id: string }[] = [];
      if (this.act === "select") {
        const stmts: Stmt[] = [];
        if (this.cnt) stmts.push({ sql: `SELECT COUNT(*) AS n FROM ${t}${this.whereSql()}`, params: this.whereParams() });
        if (!this.head) stmts.push({ sql: `SELECT ${cols} FROM ${t}${this.whereSql()}${this.ord.length ? ` ORDER BY ${this.ord.join(", ")}` : ""}${this.lim !== undefined ? ` LIMIT ${Math.max(0, this.lim | 0)}` : this.off ? " LIMIT -1" : ""}${this.off ? ` OFFSET ${this.off | 0}` : ""}`, params: this.whereParams() });
        const res = await this.run(stmts);
        if (this.cnt) count = Number(res[0]?.[0]?.n ?? 0);
        rows = this.head ? [] : (res[this.cnt ? 1 : 0] || []);
      } else if (this.act === "insert" || this.act === "upsert") {
        if (!this.vals.length) return { data: [] as T, error: null, count: 0 };
        const stmts: Stmt[] = []; const pk = this.pk();
        for (const v0 of this.vals) {
          const v = { ...v0 }; let made = false; if (!NO_UUID.has(t) && pk[0] === "id" && (v.id === undefined || v.id === null)) { v.id = crypto.randomUUID(); made = true; }
          const ks = Object.keys(v).filter((k) => v[k] !== undefined); ks.forEach((k) => { if (!COL.test(k)) throw new Error(`bad column: ${k}`); });
          let sql = `INSERT INTO ${t} (${ks.join(", ")}) VALUES (${ks.map(() => "?").join(", ")})`;
          if (this.act === "upsert") {
            const on = (this.onConf || pk.join(",")).split(",").map((x) => x.trim()); on.forEach((k) => { if (!COL.test(k)) throw new Error(`bad column: ${k}`); });
            const upd = ks.filter((k) => !on.includes(k) && !(made && k === "id")); // a new id we made never replaces an existing row's id
            // nothing else to change: a no-op update still hands back the existing row (DO NOTHING would return none,
            // and .upsert(...).select().single() would fail with "no rows returned")
            const set = upd.length ? upd : [on[0]];
            sql += ` ON CONFLICT (${on.join(", ")}) DO ${this.ignore ? "NOTHING" : `UPDATE SET ${set.map((k) => `${k} = excluded.${k}`).join(", ")}`}`;
          }
          sql += ` RETURNING ${this.hooks.after || !this.ret ? "*" : cols}`;
          stmts.push({ sql, params: ks.map((k) => toDb(v[k])) });
        }
        const res: Record<string, unknown>[][] = [];
        for (let i = 0; i < stmts.length; i += 100) {
          const part = stmts.slice(i, i + 100);
          // rows of indexed tables: refresh their search entries (ids known up front, or from what was returned)
          res.push(...await this.run(part));
        }
        rows = res.flat(); full = rows.map((x) => fromDb({ ...x }));
        if (INDEXED.has(t) && pk[0] === "id") { const ids = rows.map((r) => String(r.id)); if (ids.length) await this.run([{ sql: "SELECT 1" }], ids.map((id) => ({ table: t, id }))); }
        count = rows.length;
      } else if (this.act === "update") {
        const v = this.vals[0] || {}; const ks = Object.keys(v).filter((k) => v[k] !== undefined); if (!ks.length) return { data: [] as T, error: null };
        ks.forEach((k) => { if (!COL.test(k)) throw new Error(`bad column: ${k}`); });
        const pk = this.pk();
        const res = await this.run([{ sql: `UPDATE ${t} SET ${ks.map((k) => `${k} = ?`).join(", ")}${this.whereSql()} RETURNING ${this.hooks.after || !this.ret ? "*" : cols}`, params: [...ks.map((k) => toDb(v[k])), ...this.whereParams()] }]);
        rows = res[0] || []; count = rows.length; full = rows.map((x) => fromDb({ ...x }));
        if (INDEXED.has(t) && pk[0] === "id" && rows.length) touch.push(...rows.map((r) => ({ table: t, id: String(r.id) })));
        if (touch.length) await this.run([{ sql: "SELECT 1" }], touch);
      } else {
        const pk = this.pk();
        // index entries first (they need the rows to still be there), then the rows
        if (INDEXED.has(t) && pk[0] === "id") {
          const gone = (await this.run([{ sql: `SELECT id FROM ${t}${this.whereSql()}`, params: this.whereParams() }]))[0] || [];
          if (gone.length) await this.run([{ sql: "SELECT 1" }], gone.map((r) => ({ table: t, id: String(r.id), op: "DELETE" })) as never);
        }
        const res = await this.run([{ sql: `DELETE FROM ${t}${this.whereSql()} RETURNING ${this.hooks.after || !this.ret ? "*" : cols}`, params: this.whereParams() }]);
        rows = res[0] || []; count = rows.length; full = rows.map((x) => fromDb({ ...x }));
      }
      if (this.act !== "select" && this.hooks.after && full.length) {
        try { await this.hooks.after({ table: t, act: this.act, rows: full, before }); } catch (e) { console.error("after write", t, (e as Error).message); }
      }
      rows = rows.map(fromDb);
      // only the columns asked for (writes return whole rows for the hooks)
      if (this.act !== "select" && this.ret && cols !== "*") { const want = cols.split(", "); rows = rows.map((x) => Object.fromEntries(want.map((k) => [k, x[k]]))); }
      if (this.one) {
        if (rows.length > 1 || (this.one === "single" && rows.length === 0)) return { data: null, error: { message: rows.length ? "multiple rows returned" : "no rows returned", code: "PGRST116" }, count };
        return { data: (rows[0] ?? null) as T, error: null, count };
      }
      return { data: (this.act !== "select" && !this.ret ? null : rows) as T, error: null, count };
    } catch (e) {
      const m = (e as Error).message || "D1 error";
      return { data: null, error: { message: m, code: /UNIQUE constraint/i.test(m) ? "23505" : /FOREIGN KEY/i.test(m) ? "23503" : undefined } };
    }
  }
}

export function d1Client(run: Runner, hooks: Hooks = {}) {
  return { from<T = any>(table: string) { return new Q<T[]>(table, run, hooks); } }; // eslint-disable-line @typescript-eslint/no-explicit-any
}
