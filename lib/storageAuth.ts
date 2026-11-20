import "server-only";
import { createClient } from "@supabase/supabase-js";

export type StaffRole = "service" | "owner" | "admin" | "uploader" | "reviewer";
/** The team role behind a request: a server job holding the service key, or a signed-in team member. Null = nobody. */
export async function requestRole(req: Request): Promise<StaffRole | null> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const svc = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (svc && token === svc) return "service";
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: u } = await sb.auth.getUser(token); if (!u?.user) return null;
  const { data } = await sb.rpc("my_role"); return (data as StaffRole | null) || null;
}
const FULL: StaffRole[] = ["service", "owner", "admin"];
/** Full admin (owner, admin) or a server job. */
export async function isAdminRequest(req: Request): Promise<boolean> { const r = await requestRole(req); return !!r && FULL.includes(r); }
/** Anyone on the team (also uploaders and reviewers). */
export async function isStaffRequest(req: Request): Promise<boolean> { return !!(await requestRole(req)); }
export const isFull = (r: StaffRole | null) => !!r && FULL.includes(r);
