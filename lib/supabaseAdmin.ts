import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

// Server-only client with the service role key. Never import this in client components.
let c: SupabaseClient | null = null;
export function adminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  if (!c) c = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (i: RequestInfo | URL, init?: RequestInit) => fetch(i, { ...init, cache: "no-store" }) } });
  return c;
}
