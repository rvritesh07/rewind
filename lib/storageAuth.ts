import "server-only";
import { isPaperTeam, personOf, roleOf } from "@/lib/roles";

export type StaffRole = "service" | "owner" | "admin" | "uploader" | "reviewer" | "writer";
/** The team role behind a request: a server job holding the service key, or a signed-in team member. Null = nobody. */
export async function requestRole(req: Request): Promise<StaffRole | null> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  for (const svc of [process.env.DATA_SYNC_KEY]) if (svc?.trim() && token === svc.trim()) return "service";
  return (await roleOf(await personOf(req))) as StaffRole | null;
}
const FULL: StaffRole[] = ["service", "owner", "admin"];
/** Full admin (owner, admin) or a server job. */
export async function isAdminRequest(req: Request): Promise<boolean> { const r = await requestRole(req); return !!r && FULL.includes(r); }
/** Anyone on the team who works with papers (also uploaders and reviewers, not writers). */
export async function isStaffRequest(req: Request): Promise<boolean> { return isPaperTeam(await requestRole(req)); }
export const isFull = (r: StaffRole | null) => !!r && FULL.includes(r);
