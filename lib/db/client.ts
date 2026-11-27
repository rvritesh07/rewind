"use client";
// The browser's way to the database: the same chained style as supabase-js (db.from("papers").select("*").eq(...)),
// but every request goes through our server (app/api/db), signed in as the student. Awaiting a query runs it.
import { supabase } from "@/lib/supabase";
import type { Filter, Result, Spec } from "./spec";

// requests in flight, for the admin panel's activity bar ("rw:db" events); a write also says which table changed
// ("rw:db-write"), so cached lists of that table are read again
let busy = 0;
const tell = () => { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("rw:db", { detail: busy })); };
async function run<T>(s: Spec): Promise<Result<T>> {
  busy++; tell();
  try { const r = await send<T>(s);
    if (s.table && s.action && s.action !== "select" && !r.error && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("rw:db-write", { detail: s.table }));
    return r;
  } finally { busy--; tell(); }
}
async function send<T>(s: Spec): Promise<Result<T>> {
  try {
    const tok = (await supabase()?.auth.getSession())?.data.session?.access_token;
    const r = await fetch("/api/db", { method: "POST", headers: { "content-type": "application/json", ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify(s) });
    const j = (await r.json().catch(() => null)) as Result<T> | null;
    return j || { data: null, error: { message: `HTTP ${r.status}` } };
  } catch (e) { return { data: null, error: { message: (e as Error).message || "Network error" } }; }
}

class Query<T = any> implements PromiseLike<Result<T>> { // eslint-disable-line @typescript-eslint/no-explicit-any
  constructor(private s: Spec) {}
  private add(f: Filter) { this.s.filters = [...(this.s.filters || []), f]; return this; }
  select(columns = "*", o?: { count?: "exact"; head?: boolean }) {
    if (this.s.action && this.s.action !== "select") { this.s.returning = true; this.s.columns = columns; return this; }
    this.s.action = "select"; this.s.columns = columns; if (o?.count) { this.s.count = o.count; this.s.head = o.head; } return this;
  }
  insert(values: unknown, o?: { count?: "exact" }) { this.s.action = "insert"; this.s.values = values; if (o?.count) this.s.count = o.count; return this; }
  update(values: unknown, o?: { count?: "exact" }) { this.s.action = "update"; this.s.values = values; if (o?.count) this.s.count = o.count; return this; }
  upsert(values: unknown, o?: { onConflict?: string; ignoreDuplicates?: boolean; count?: "exact" }) { this.s.action = "upsert"; this.s.values = values; this.s.onConflict = o?.onConflict; this.s.ignoreDuplicates = o?.ignoreDuplicates; if (o?.count) this.s.count = o.count; return this; }
  delete(o?: { count?: "exact" }) { this.s.action = "delete"; if (o?.count) this.s.count = o.count; return this; }
  eq(col: string, val: unknown) { return this.add({ op: "eq", col, val }); }
  neq(col: string, val: unknown) { return this.add({ op: "neq", col, val }); }
  in(col: string, val: readonly unknown[]) { return this.add({ op: "in", col, val: [...val] }); }
  is(col: string, val: unknown) { return this.add({ op: "is", col, val }); }
  ilike(col: string, val: string) { return this.add({ op: "ilike", col, val }); }
  gte(col: string, val: unknown) { return this.add({ op: "gte", col, val }); }
  gt(col: string, val: unknown) { return this.add({ op: "gt", col, val }); }
  lte(col: string, val: unknown) { return this.add({ op: "lte", col, val }); }
  lt(col: string, val: unknown) { return this.add({ op: "lt", col, val }); }
  match(o: Record<string, unknown>) { for (const [col, val] of Object.entries(o)) this.add({ op: "eq", col, val }); return this; }
  order(col: string, o?: { ascending?: boolean; nullsFirst?: boolean }) { this.s.order = [...(this.s.order || []), { col, ...o }]; return this; }
  limit(n: number) { this.s.limit = n; return this; }
  range(a: number, b: number) { this.s.range = [a, b]; return this; }
  single() { this.s.single = "single"; return this as unknown as Query<T extends (infer U)[] ? U : T>; }
  maybeSingle() { this.s.single = "maybe"; return this as unknown as Query<T extends (infer U)[] ? U : T>; }
  then<A = Result<T>, B = never>(ok?: ((v: Result<T>) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return run<T>(this.s).then(ok, bad);
  }
}

export const db = {
  from<T = any>(table: string) { return new Query<T[]>({ table }); }, // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc<T = any>(name: string, args?: Record<string, unknown>): PromiseLike<Result<T>> { return run<T>({ rpc: name, args }); }, // eslint-disable-line @typescript-eslint/no-explicit-any
};
