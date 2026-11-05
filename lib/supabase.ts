import { createClient, SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const isConfigured = Boolean(url && key);
export const BUCKET = "papers";

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  if (!isConfigured) return null;
  if (client) return client;
  const onServer = typeof window === "undefined";
  client = createClient(url!, key!, {
    auth: { persistSession: !onServer, autoRefreshToken: !onServer },
    // On the server, cache reads for 60s so the site stays fast; new uploads show up within a minute.
    global: onServer
      ? { fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, next: { revalidate: 60 } } as RequestInit) }
      : undefined,
  });
  return client;
}

export function fileUrl(path: string) {
  if (path.startsWith("r2/")) return `/api/file?p=${encodeURIComponent(path)}`; // R2: signed link via our API
  return `${url}/storage/v1/object/public/${BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
