import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isR2, r2On, r2Put, r2Delete, R2_PREFIX } from "./r2";

/** Save a paper PDF. Goes to R2 when it is configured (returns "r2/<path>"), (all files live there now). */
export async function savePaperFile(sb: SupabaseClient, path: string, bytes: Uint8Array): Promise<string> {
  void sb; const p = R2_PREFIX + path;
  if (r2On()) { await r2Put(p, bytes); return p; }
  // GitHub jobs (the crawler) hold no R2 keys: the site signs the upload for them (DATA_SYNC_KEY), as the other jobs do
  if (!process.env.DATA_SYNC_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("storage: R2 is not set up");
  const { presign, putSigned } = await import("../scripts/siteFiles");
  const s = await presign(p); if (!s) throw new Error("storage: R2 is not set up on the site");
  await putSigned(s.url, bytes); return s.path;
}
export async function deletePaperFiles(sb: SupabaseClient, paths: Array<string | null | undefined>) {
  const list = paths.filter(Boolean) as string[];
  void sb; for (const p of list.filter(isR2)) await r2Delete(p).catch(() => {});
}
