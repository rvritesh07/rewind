import "server-only";
import { createClient } from "@supabase/supabase-js";
import { adminClient } from "@/lib/supabaseAdmin";
import { d1All, d1Run } from "@/lib/d1";

// Team roles, kept on Cloudflare D1: the owner is in `admins`; everyone else is in `team` by email and gets their
// role once that email has signed in (confirmed). Only sign-in itself still asks Supabase who a token belongs to.
export type Role = "owner" | "admin" | "uploader" | "reviewer";
type Person = { id: string; email: string | null; confirmed: boolean };

/** The signed-in person behind a request (from their sign-in token). */
export async function personOf(req: Request): Promise<Person | null> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""); if (!token) return null;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await sb.auth.getUser(token); const u = data.user; if (!u) return null;
  return { id: u.id, email: u.email?.toLowerCase() || null, confirmed: !!u.email_confirmed_at };
}
const people = new Map<string, { at: number; p: Person | null }>();
/** A person by id (for logging work done on someone's behalf); cached for 5 minutes. */
export async function personById(id: string): Promise<Person | null> {
  const c = people.get(id); if (c && Date.now() - c.at < 300_000) return c.p;
  const { data } = await adminClient().auth.admin.getUserById(id).catch(() => ({ data: { user: null } }));
  const u = data.user; const p = u ? { id: u.id, email: u.email?.toLowerCase() || null, confirmed: !!u.email_confirmed_at } : null;
  people.set(id, { at: Date.now(), p }); return p;
}
export async function roleOf(p: Person | null): Promise<Role | null> {
  if (!p) return null;
  const r = await d1All<{ owner: number; role: string | null }>("SELECT EXISTS (SELECT 1 FROM admins WHERE user_id = ?) owner, (SELECT role FROM team WHERE email = ?) role", [p.id, p.email || ""]);
  if (r[0]?.owner) return "owner";
  return p.confirmed && r[0]?.role ? (r[0].role as Role) : null;
}
export const roleOfId = async (id: string | null | undefined) => (id ? roleOf(await personById(id)) : null);
export const isFullRole = (r: string | null | undefined) => r === "owner" || r === "admin";

/** One line in the team's activity log — only for team members, like before. */
export async function logStaff(uid: string | null | undefined, act: string, what: string, ref?: string | null) {
  if (!uid) return;
  const p = await personById(uid); const role = await roleOf(p); if (!role) return;
  await d1Run("INSERT INTO team_log (user_id, email, role, action, what, ref) VALUES (?, ?, ?, ?, ?, ?)", [uid, p?.email || null, role, act, what.slice(0, 300), ref || null]).catch((e) => console.error("team log", (e as Error).message));
}
