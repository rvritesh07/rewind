import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

// Server-only reader for public pages. Uses the service role key, so the public (browser) key can be locked
// out of paper data entirely — scrapers can't skip the website and read the database directly.
// Reads are cached for 60s, like before.
let c: SupabaseClient | null = null;
export function db(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (!c) c = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (i: RequestInfo | URL, init?: RequestInit) => fetch(i, { ...init, next: { revalidate: 60 } } as RequestInit) } });
  return c;
}
