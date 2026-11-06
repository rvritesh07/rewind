"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET } from "./supabase";
import { ensureHuman } from "@/components/Turnstile";

const tokenOf = async (sb: SupabaseClient) => (await sb.auth.getSession()).data.session?.access_token || "";
/** Upload a paper PDF from the browser: straight to R2 when configured, else Supabase Storage. Returns the stored path. */
export async function uploadPaperFile(sb: SupabaseClient, path: string, file: Blob): Promise<string> {
  await ensureHuman();
  const r = await fetch("/api/storage/presign", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await tokenOf(sb)}` }, body: JSON.stringify({ path }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Upload not allowed (${r.status})`);
  if (j.fallback) { const up = await sb.storage.from(BUCKET).upload(path, file, { contentType: "application/pdf", upsert: false }); if (up.error) throw new Error(up.error.message); return path; }
  const put = await fetch(j.url, { method: "PUT", body: file, headers: { "content-type": "application/pdf" } });
  if (!put.ok) throw new Error(`Upload failed (${put.status})`);
  return j.path as string;
}
export async function removePaperFiles(sb: SupabaseClient, paths: Array<string | null | undefined>) {
  const list = paths.filter(Boolean) as string[]; const r2 = list.filter((p) => p.startsWith("r2/")), sup = list.filter((p) => !p.startsWith("r2/"));
  if (r2.length) await fetch("/api/storage/delete", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await tokenOf(sb)}` }, body: JSON.stringify({ paths: r2 }) }).catch(() => {});
  for (let i = 0; i < sup.length; i += 100) await sb.storage.from(BUCKET).remove(sup.slice(i, i + 100));
}
