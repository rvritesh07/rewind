// Runs the scanner's heavy work off the main thread, so the camera view and animations stay smooth.


import { run } from "./ops";

const ctx = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage: (m: unknown, t?: Transferable[]) => void };
ctx.onmessage = (e) => {
  const { id, ...msg } = e.data;
  try { const { out, transfer } = run(msg); ctx.postMessage({ id, out }, transfer); }
  catch (err) { ctx.postMessage({ id, error: String((err as Error)?.message || err) }); }
};


