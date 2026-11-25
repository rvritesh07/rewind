import "server-only";
import { personOf, roleOf } from "@/lib/roles";

// Who is calling (from their sign-in token) and their admin-panel role: owner, admin, uploader, reviewer or null.
export type Who = { uid: string; role: string | null } | null;
export async function who(req: Request, withRole = false): Promise<Who> {
  const p = await personOf(req); if (!p) return null;
  return { uid: p.id, role: withRole ? await roleOf(p) : null };
}
export const isStaff = (w: Who) => !!w?.role; // anyone on the team (the database's is_editor)
export const isAdminRole = (w: Who) => w?.role === "owner" || w?.role === "admin";
