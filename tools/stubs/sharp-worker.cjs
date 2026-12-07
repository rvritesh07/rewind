// The Cloudflare Worker's stand-in for sharp (next.config.mjs): sharp is native code that only runs in the rewind-heavy
// container. Failing on load keeps the callers' fallbacks working (lib/og.tsx goes on to Cloudflare Images).
throw new Error("sharp runs only in the rewind-heavy container");
