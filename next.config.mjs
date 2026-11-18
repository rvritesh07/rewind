/** @type {import('next').NextConfig} */
// The Turnstile site key is public by design (it's in every page). Accept it under either name.
const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || process.env.NEXT_TURNSTILE_SITE_KEY || "";
const nextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_TURNSTILE_SITE_KEY: siteKey },
  // MuPDF (PDF → page images for cutting out diagrams) ships WebAssembly: load it from node_modules, don't bundle it
  experimental: { serverComponentsExternalPackages: ["mupdf", "sharp"] },
  // the home scene's files: browsers and Vercel's CDN keep them for a day and refresh quietly in the background for a week
  async headers() {
    return [
      { source: "/sky/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/pdf.worker.min.js", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }] },
    ];
  },
  // pdf.js (the in-page paper viewer) has an optional Node-only "canvas" dependency the browser build never uses
  webpack(config) { config.resolve.alias = { ...(config.resolve.alias || {}), canvas: false }; return config; },
};
export default nextConfig;
