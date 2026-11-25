import "server-only";
import { createClient } from "@supabase/supabase-js";

// Who is calling (from their sign-in token) and their admin-panel role: owner, admin, uploader, reviewer or null.
export type Who = { uid: string; role: string | null } | null;
export async function who(req: Request, withRole = false): Promise<Who> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""); if (!token) return null;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await sb.auth.getUser(token); const uid = data.user?.id; if (!uid) return null;
  if (!withRole) return { uid, role: null };
  const { data: role } = await sb.rpc("my_role");
  return { uid, role: (role as string | null) || null };
}
export const isStaff = (w: Who) => !!w?.role; // anyone on the team (the database's is_editor)
export const isAdminRole = (w: Who) => w?.role === "owner" || w?.role === "admin";
