import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";

// Next's cache (unstable_cache answers: the catalog, categories, lists) lives in R2, which sits in one region; the
// regional cache keeps a copy in each Cloudflare location's own cache, so a page in India doesn't wait on a far-away
// R2 read every time.
export default defineCloudflareConfig({ incrementalCache: withRegionalCache(r2IncrementalCache, { mode: "long-lived" }) });
