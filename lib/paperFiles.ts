import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isR2, r2On, r2Put, r2Delete, R2_PREFIX } from "./r2";

/** Save a paper PDF. Goes to R2 when it is configured (returns "r2/<path>"), (all files live there now). */
export async function savePaperFile(sb: SupabaseClient, path: string, bytes: Uint8Array): Promise<string> {
  void sb; if (!r2On()) throw new Error("storage: R2 is not set up");
  const p = R2_PREFIX + path; await r2Put(p, bytes); return p;
}
export async function deletePaperFiles(sb: SupabaseClient, paths: Array<string | null | undefined>) {
  const list = paths.filter(Boolean) as string[];
  void sb; for (const p of list.filter(isR2)) await r2Delete(p).catch(() => {});
}
