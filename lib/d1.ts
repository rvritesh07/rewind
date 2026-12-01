import "server-only";
import { dataFetch } from "./dataFetch";

// The website's own tables on Cloudflare D1 (notifications, announcements, push keys…), through the data service's
// /q endpoint. Server only: the key never reaches a browser.
const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
let key = (process.env.DATA_SYNC_KEY || "").trim(); // a pasted key may carry a trailing space or line break
export async function syncKey() {
  if (!key) key = (process.env.DATA_SYNC_KEY || "").trim();
  if (!key) throw new Error("DATA_SYNC_KEY is not set");
  return key;
}
export const isSyncKey = async (k: string | null) => !!k && k === (await syncKey().catch(() => ""));

type Stmt = { sql: string; params?: unknown[] };
// who is asking, for the data service's read counts: the GitHub jobs (crawler, backups…) or the website
const FROM = process.env.GITHUB_WORKFLOW ? `gh-${process.env.GITHUB_WORKFLOW.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 14)}` : "site";
/** Runs statements together (all or nothing) and returns the rows of each. */
export async function d1Batch(stmts: Stmt[], touch?: { table: string; id: string; op?: string }[]): Promise<Record<string, unknown>[][]> {
  const r = await dataFetch(`${API}/q`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": await syncKey(), "x-from": FROM }, body: JSON.stringify({ stmts, ...(touch?.length ? { touch } : {}) }), cache: "no-store", signal: AbortSignal.timeout(25_000) });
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

// Cloudflare Workers Paid (since 1 Dec 2026): D1 includes 25 billion rows read and 50 million rows written a month (no
// daily cap; past that it's $0.001 per million reads and $1 per million writes). The data service counts each day's
// reads and writes as they happen (GET /usage). Batch jobs (crawler, paper reader, AI reviewer) take a daily share that
// keeps a month well inside what's included, so Rewind's D1 bill stays at the plan's $5.
export const D1_DAILY_READS = 800_000_000; // ≈ 25B a month, for the admin's usage view
export const D1_CRAWL_STOP = 300_000_000;
export async function d1Usage(): Promise<{ day: string; reads: number; writes: number; top: { tag: string; reads: number; writes: number; calls: number }[] } | null> {
  try {
    const r = await dataFetch(`${API}/usage`, { headers: { "x-sync-key": await syncKey(), "x-from": FROM }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
/** Rows read today so far (0 when the count can't be had: never blocks work on its own). */
export async function d1ReadsToday() { return (await d1Usage())?.reads || 0; }

// Writes: 50M a month included ≈ 1.6M a day. Jobs stop at 1.2M a day; the rest is the website's own saves (sign-ins,
// Saved, Revi's answers, uploads) and headroom. (On the free plan, 28 Nov 2026, the crawler used up the old 100k a day.)
export const D1_DAILY_WRITES = 1_600_000;
export const D1_JOB_WRITE_STOP = 1_200_000;
/** For batch jobs: why to stop now (today's reads or writes past the jobs' share), or null to carry on. */
export async function d1JobStop(): Promise<string | null> {
  const u = await d1Usage(); if (!u) return null; // the count can't be had: never blocks work on its own
  if (u.reads > D1_CRAWL_STOP) return `${Math.round(u.reads / 1e6)}M database reads used today (the jobs' daily share)`;
  if (u.writes > D1_JOB_WRITE_STOP) return `${Math.round(u.writes / 1e5) / 10}M database writes used today (the jobs' daily share)`;
  return null;
}

/** Runs fn; only if one of its tables is missing (a brand-new database) is make() run first and fn tried again — so
 *  normal requests don't pay a CREATE TABLE (a write to the database's home region) on every new worker copy. */
export async function withTable<T>(fn: () => Promise<T>, make: () => Promise<unknown>): Promise<T> {
  try { return await fn(); }
  catch (e) { if (!/no such table/i.test(String((e as Error)?.message))) throw e; await make(); return fn(); }
}
