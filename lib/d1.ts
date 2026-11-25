import "server-only";
import { adminClient } from "@/lib/supabaseAdmin";

// The website's own tables on Cloudflare D1 (notifications, announcements, push keys…), through the data service's
// /q endpoint. Server only: the key never reaches a browser.
const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
let key = process.env.DATA_SYNC_KEY || "";
export async function syncKey() {
  if (!key) { const { data } = await adminClient().rpc("d1_sync_key"); key = typeof data === "string" ? data : ""; }
  if (!key) throw new Error("data service key unavailable");
  return key;
}
export const isSyncKey = async (k: string | null) => !!k && k === (await syncKey().catch(() => ""));

type Stmt = { sql: string; params?: unknown[] };
/** Runs statements together (all or nothing) and returns the rows of each. */
export async function d1Batch(stmts: Stmt[], touch?: { table: string; id: string; op?: string }[]): Promise<Record<string, unknown>[][]> {
  const r = await fetch(`${API}/q`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": await syncKey() }, body: JSON.stringify({ stmts, ...(touch?.length ? { touch } : {}) }), cache: "no-store", signal: AbortSignal.timeout(25_000) });
  const j = (await r.json().catch(() => ({}))) as { results?: Record<string, unknown>[][]; error?: string };
  if (!r.ok || !j.results) throw new Error(j.error || `data service ${r.status}`);
  return j.results;
}
export async function d1All<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> { return (await d1Batch([{ sql, params }]))[0] as T[]; }
export async function d1One<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> { return ((await d1All<T>(sql, params))[0] as T) ?? null; }
export async function d1Run(sql: string, params: unknown[] = []) { await d1Batch([{ sql, params }]); }
/** IN (?, ?, …) for a list */
export const marks = (xs: unknown[]) => xs.map(() => "?").join(",");
export const uuid = () => crypto.randomUUID();
