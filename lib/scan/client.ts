"use client";
// Talks to the scanner workers, answers matched by id; falls back to the main thread. Two workers: live edge finding
// ("live") never waits behind a page being straightened and cleaned ("page"), which takes a phone a second or more.
import type { Job } from "./ops";

type Lane = "live" | "page";
const workers: Partial<Record<Lane, Worker | null>> = {}; let seq = 0;
const waiting = new Map<number, { ok: (v: unknown) => void; bad: (e: Error) => void }>();

function get(lane: Lane): Worker | null {
  if (workers[lane] !== undefined) return workers[lane]!;
  try {
    const w = new Worker(new URL("./scan.worker.ts", import.meta.url));
    w.onmessage = (e) => { const x = waiting.get(e.data.id); if (!x) return; waiting.delete(e.data.id); if (e.data.error) x.bad(new Error(e.data.error)); else x.ok(e.data.out); };
    w.onerror = () => { for (const x of waiting.values()) x.bad(new Error("worker")); waiting.clear(); w.terminate(); workers[lane] = null; };
    workers[lane] = w;
  } catch { workers[lane] = null; }
  return workers[lane]!;
}

export async function job<T>(j: Job, transfer: Transferable[] = []): Promise<T> {
  const w = get(j.op === "detect" || j.op === "align" ? "live" : "page"); // the corner model is loaded once, in the live worker
  if (w) {
    try {
      return await new Promise<T>((ok, bad) => { const id = ++seq; waiting.set(id, { ok: ok as (v: unknown) => void, bad }); w.postMessage({ id, ...j }, transfer); });
    } catch (e) { if (j.op === "align") throw e; /* the rest falls through to the main thread */ }
  }
  if (j.op === "align") return (await (await import("./aligner")).align(j.img)) as T;
  const { run } = await import("./ops"); return run(j).out as T;
}
export function stopWorker() { for (const k of Object.keys(workers) as Lane[]) { workers[k]?.terminate(); delete workers[k]; } waiting.clear(); }
