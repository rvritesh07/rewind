"use client";
// Meaning vectors for search words in the browser: transformers.js with all-MiniLM-L6-v2 (8-bit, 23 MB), served from
// Rewind itself (/models, /ort). The same model the "Question index" job used for the questions, so the two compare.
// Loaded only when someone searches questions, and not at all on a data-saver connection.
let pipe: Promise<((t: string, o: object) => Promise<{ data: Float32Array }>) | null> | null = null;
const slow = () => { const c = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection; return !!c && (c.saveData || /2g/.test(c.effectiveType || "")); };
export function embedder() {
  return (pipe ??= (async () => {
    if (slow()) return null;
    try {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = "/models/";
      const wasm = env.backends.onnx.wasm!; wasm.wasmPaths = "/ort/"; wasm.numThreads = 1;
      return (await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8", device: "wasm" })) as unknown as (t: string, o: object) => Promise<{ data: Float32Array }>;
    } catch (e) { console.warn("meaning search unavailable", e); return null; }
  })());
}
export async function embed(text: string): Promise<number[] | null> {
  const p = await embedder(); if (!p) return null;
  return Array.from((await p(text, { pooling: "mean", normalize: true })).data);
}
