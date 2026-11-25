// The browser's sign-in (Rewind's own, lib/authClient). Kept under the old name so the screens that call
// supabase().auth… work unchanged; there is no Supabase connection any more.
import type { SupabaseClient } from "@supabase/supabase-js";
import { auth } from "./authClient";

export const isConfigured = true;
export const BUCKET = "papers";
const client = { auth } as unknown as SupabaseClient;
export function supabase(): SupabaseClient | null { return client; }

/** Link to a stored paper PDF (all on R2: a signed link via our API). */
export function fileUrl(path: string) {
  return `/api/file?p=${encodeURIComponent(path)}`;
}
