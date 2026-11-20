"use client";
// Talks to the scanner worker: one job at a time per call, answers matched by id. Falls back to the main thread.
import type { Job } from "./ops";

let worker: Worker | null | undefined; let seq = 0;
const waiting = new Map<number, { ok: (v: unknown) => void; bad: (e: Error) => void }>();

function get(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./scan.worker.ts", import.meta.url));
    worker.onmessage = (e) => { const w = waiting.get(e.data.id); if (!w) return; waiting.delete(e.data.id); if (e.data.error) w.bad(new Error(e.data.error)); else w.ok(e.data.out); };
    worker.onerror = () => { for (const w of waiting.values()) w.bad(new Error("worker")); waiting.clear(); worker?.terminate(); worker = null; };
  } catch { worker = null; }
  return worker;
}

export async function job<T>(j: Job, transfer: Transferable[] = []): Promise<T> {
  const w = get();
  if (w) {
    try {
      return await new Promise<T>((ok, bad) => { const id = ++seq; waiting.set(id, { ok: ok as (v: unknown) => void, bad }); w.postMessage({ id, ...j }, transfer); });
    } catch { /* fall through to the main thread */ }
  }
  const { run } = await import("./ops"); return run(j).out as T;
}
export function stopWorker() { worker?.terminate(); worker = undefined; waiting.clear(); }
