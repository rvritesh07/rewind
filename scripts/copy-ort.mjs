// Copies ONNX Runtime's WebAssembly engine (plain CPU build, ~14 MB, ~3.5 MB compressed) next to the site, so the
// scanner's corner model and the question-search embedding model load it from Rewind itself, not a CDN.
// Runs before every build and dev start (npm "prebuild"/"predev").
import { copyFileSync, mkdirSync } from "node:fs";
const from = "node_modules/onnxruntime-web/dist/", to = "public/ort/";
mkdirSync(to, { recursive: true });
for (const f of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) copyFileSync(from + f, to + f);
