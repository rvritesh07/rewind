import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Admin user (Supabase session token) or a server job holding the service role key. */
export async function isAdminRequest(req: Request): Promise<boolean> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const svc = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (svc && token === svc) return true;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: u } = await sb.auth.getUser(token); if (!u?.user) return false;
  const { data } = await sb.rpc("is_admin"); return Boolean(data);
}
