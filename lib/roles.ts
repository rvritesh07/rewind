import "server-only";
import { claimsOf, findById } from "@/lib/auth";
import { d1All, d1Run } from "@/lib/d1";

// Team roles, kept on Cloudflare D1: the owner is in `admins`; everyone else is in `team` by email and gets their
// role once that email has signed in (confirmed). Who a request comes from = Rewind's own sign-in token (lib/auth).
export type Role = "owner" | "admin" | "uploader" | "reviewer" | "writer"; // a writer only reaches the blog: isPaperTeam is false for them
type Person = { id: string; email: string | null; confirmed: boolean };

/** The signed-in person behind a request (from their sign-in token). */
export async function personOf(req: Request): Promise<Person | null> {
  const c = await claimsOf(req); if (!c) return null;
  return { id: c.sub, email: c.email?.toLowerCase() || null, confirmed: !!c.ec };
}
const people = new Map<string, { at: number; p: Person | null }>();
/** A person by id (for logging work done on someone's behalf); cached for 5 minutes. */
export async function personById(id: string): Promise<Person | null> {
  const c = people.get(id); if (c && Date.now() - c.at < 300_000) return c.p;
  const u = await findById(id).catch(() => null); const p = u ? { id: u.id, email: u.email, confirmed: !!u.email_confirmed_at } : null;
  people.set(id, { at: Date.now(), p }); return p;
}
// shortcut: a role change reaches a running server within 30 s; fine for a small team, revisit if roles change often
const roles = new Map<string, { at: number; r: Role | null }>();
export async function roleOf(p: Person | null): Promise<Role | null> {
  if (!p) return null;
  const key = `${p.id}|${p.email || ""}|${p.confirmed ? 1 : 0}`; const hit = roles.get(key);
  if (hit && Date.now() - hit.at < 30_000) return hit.r;
  const r0 = await roleLookup(p); roles.set(key, { at: Date.now(), r: r0 }); return r0;
}
async function roleLookup(p: Person): Promise<Role | null> {
  const r = await d1All<{ owner: number; role: string | null }>("SELECT EXISTS (SELECT 1 FROM admins WHERE user_id = ?) owner, (SELECT role FROM team WHERE email = ?) role", [p.id, p.email || ""]);
  if (r[0]?.owner) return "owner";
  return p.confirmed && r[0]?.role ? (r[0].role as Role) : null;
}
export const roleOfId = async (id: string | null | undefined) => (id ? roleOf(await personById(id)) : null);
/** Anyone on the team who works with papers (everyone but writers). */
export const isPaperTeam = (r: string | null | undefined) => !!r && r !== "writer";
export const isFullRole = (r: string | null | undefined) => r === "owner" || r === "admin";

/** One line in the team's activity log — only for team members, like before. */
export async function logStaff(uid: string | null | undefined, act: string, what: string, ref?: string | null) {
  if (!uid) return;
  const p = await personById(uid); const role = await roleOf(p); if (!role) return;
  await d1Run("INSERT INTO team_log (user_id, email, role, action, what, ref) VALUES (?, ?, ?, ?, ?, ?)", [uid, p?.email || null, role, act, what.slice(0, 300), ref || null]).catch((e) => console.error("team log", (e as Error).message));
}
