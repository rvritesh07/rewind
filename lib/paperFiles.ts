import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isR2, r2On, r2Put, r2Delete, R2_PREFIX } from "./r2";

const BUCKET = "papers";
/** Save a paper PDF. Goes to R2 when it is configured (returns "r2/<path>"), else to Supabase Storage. */
export async function savePaperFile(sb: SupabaseClient, path: string, bytes: Uint8Array): Promise<string> {
  if (r2On()) { const p = R2_PREFIX + path; await r2Put(p, bytes); return p; }
  const up = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (up.error) throw new Error(`storage: ${up.error.message}`);
  return path;
}
export async function deletePaperFiles(sb: SupabaseClient, paths: Array<string | null | undefined>) {
  const list = paths.filter(Boolean) as string[];
  const r2 = list.filter(isR2), sup = list.filter((p) => !isR2(p));
  for (const p of r2) await r2Delete(p).catch(() => {});
  for (let i = 0; i < sup.length; i += 100) await sb.storage.from(BUCKET).remove(sup.slice(i, i + 100));
}
