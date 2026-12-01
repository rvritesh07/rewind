/** @type {import('next').NextConfig} */
// The Turnstile site key is public by design (it's in every page). Accept it under either name.
const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || process.env.NEXT_TURNSTILE_SITE_KEY || "";
const nextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_TURNSTILE_SITE_KEY: siteKey },
  // MuPDF (PDF → page images for cutting out diagrams) ships WebAssembly: load it from node_modules, don't bundle it
  // Back to a list puts you where you were: lists you just saw are kept in the browser for 2 minutes (no fresh page,
  // fewer database reads), and the browser restores the scroll position itself.
  serverExternalPackages: ["mupdf", "sharp"],
  // the heavy container (heavy/Dockerfile) runs the same app as a plain Node server
  ...(process.env.STANDALONE ? { output: "standalone" } : {}),
  experimental: { staleTimes: { dynamic: 120 }, scrollRestoration: true },
  // the home scene's files: browsers and Vercel's CDN keep them for a day and refresh quietly in the background for a week
  // On Cloudflare (HEAVY_URL set at build): routes that need MuPDF or sharp, which only run on Vercel's Node, are passed
  // to the Vercel copy of the site. They're the rare ones: paper uploads, Revi on your own paper, the admin tools.
  async rewrites() {
    const heavy = process.env.HEAVY_URL?.replace(/\/$/, "");
    if (!heavy) return [];
    const paths = ["/api/upload", "/api/ai/upload", "/api/admin/bundle", "/api/admin/crawl", "/api/admin/retype", "/api/cron/crawl"];
    return { beforeFiles: paths.map((p) => ({ source: p, destination: heavy + p })) };
  },
  async headers() {
    // basic protection on every page: no embedding in other sites, no MIME guessing, only the origin sent to other sites,
    // no camera/mic/location for anything we embed
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
    ];
    return [
      { source: "/:path*", headers: security },
      { source: "/sky/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/pdf.worker.min.js", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }] },
    ];
  },
  // pdf.js (the in-page paper viewer) has an optional Node-only "canvas" dependency the browser build never uses
  // ONNX Runtime (scanner corner model, question-search embeddings): one plain WebAssembly CPU build for everything,
  // its engine file served from /ort/ (scripts/copy-ort.mjs). transformers.js asks for the WebGPU build, whose engine
  // is twice the size; the CPU one is plenty for these small models.
  webpack(config, { isServer }) {
    const ortWasm = new URL("./node_modules/onnxruntime-web/dist/ort.wasm.min.mjs", import.meta.url).pathname;
    const tjs = new URL("./node_modules/@huggingface/transformers/dist/transformers.web.js", import.meta.url).pathname; // the browser build (no ONNX Runtime inside)
    config.resolve.alias = { ...(config.resolve.alias || {}), canvas: false, "onnxruntime-web/webgpu$": ortWasm, "onnxruntime-web/wasm$": ortWasm, "onnxruntime-web$": ortWasm, "@huggingface/transformers$": tjs };
    // ORT points at its own file with new URL("ort.wasm.min.mjs", import.meta.url); webpack would copy it out as an
    // asset, which the minifier then rejects. The engine's location is set by us (wasmPaths), so leave those URLs alone.
    // the page scanner only runs in the browser; the server copy of the upload page never loads it (and the Cloudflare
    // build can't follow its lazy-loaded parts)
    if (isServer) config.resolve.alias.scanic = false;
    config.module.rules.push({ test: /[\\/]onnxruntime-web[\\/]dist[\\/].*\.mjs$/, parser: { url: false, worker: false } });
    return config;
  },
};
export default nextConfig;
