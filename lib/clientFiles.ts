"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureHuman } from "@/components/Turnstile";

const tokenOf = async (sb: SupabaseClient) => (await sb.auth.getSession()).data.session?.access_token || "";
/** Upload a paper PDF from the browser: straight to R2. Returns the stored path. */
export async function uploadPaperFile(sb: SupabaseClient, path: string, file: Blob): Promise<string> {
  await ensureHuman();
  const r = await fetch("/api/storage/presign", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await tokenOf(sb)}` }, body: JSON.stringify({ path }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Upload not allowed (${r.status})`);
  if (j.fallback || !j.url) throw new Error("File storage isn't available right now — try again in a minute.");
  const put = await fetch(j.url, { method: "PUT", body: file, headers: { "content-type": "application/pdf" } });
  if (!put.ok) throw new Error(`Upload failed (${put.status})`);
  return j.path as string;
}
export async function removePaperFiles(sb: SupabaseClient, paths: Array<string | null | undefined>) {
  const r2 = (paths.filter(Boolean) as string[]).filter((p) => p.startsWith("r2/"));
  if (r2.length) await fetch("/api/storage/delete", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await tokenOf(sb)}` }, body: JSON.stringify({ paths: r2 }) }).catch(() => {});
}
