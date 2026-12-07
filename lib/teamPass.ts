import "server-only";
import { macOf } from "./auth";
import { same } from "./plusSign";

// /admin is a plain "page not found" for everyone except the team: a team member signed in on the site gets this
// signed cookie (app/api/admin/pass, after the server checks their role) and only then sees the admin pages. The
// admin data itself is checked by role on every call as before; this only hides the door. 12 hours at most.
export const TEAM_COOKIE = "rw_t";
export async function teamCookie(uid: string) {
  const end = Date.now() + 12 * 3600_000, v = `${uid}.${end}`;
  return `${TEAM_COOKIE}=${v}.${await macOf(`team:${v}`)}; Path=/; Max-Age=${12 * 3600}; HttpOnly; Secure; SameSite=Strict`;
}
export const teamCookieOff = `${TEAM_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
export async function teamPassOk(value: string | undefined): Promise<boolean> {
  const m = (value || "").match(/^([0-9a-f-]{36})\.(\d{10,15})\.([A-Za-z0-9_-]{20,})$/i);
  if (!m || Number(m[2]) < Date.now()) return false;
  try { return same(m[3], await macOf(`team:${m[1]}.${m[2]}`)); } catch { return false; }
}
