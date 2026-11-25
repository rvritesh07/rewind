import "server-only";
import { d1All } from "@/lib/d1";

// "No more than <max> per <win> seconds" counters, on Cloudflare D1 (they were the database's rate_hit before).
// One statement counts every key at once. Returns false when any key is over its limit. Old counters are cleared by
// the data service every hour.
export async function rateHit(keys: string[], win: number, max: number): Promise<boolean> {
  if (!keys.length) return true;
  const now = Math.floor(Date.now() / 1000), bucket = Math.floor(now / win), exp = (bucket + 1) * win;
  const rows = await d1All<{ n: number }>(
    `INSERT INTO hit_counts (k, bucket, n, exp) VALUES ${keys.map(() => "(?, ?, 1, ?)").join(",")} ON CONFLICT (k, bucket) DO UPDATE SET n = n + 1 RETURNING n`,
    keys.flatMap((k) => [`${k}|${win}`, bucket, exp]));
  return !rows.some((r) => r.n > max);
}
