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
    return [{ source: "/sky/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] }];
  },
};
export default nextConfig;
