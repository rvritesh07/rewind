/** @type {import('next').NextConfig} */
// The Turnstile site key is public by design (it's in every page). Accept it under either name.
const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || process.env.NEXT_TURNSTILE_SITE_KEY || "";
const nextConfig = { reactStrictMode: true, env: { NEXT_PUBLIC_TURNSTILE_SITE_KEY: siteKey } };
export default nextConfig;
