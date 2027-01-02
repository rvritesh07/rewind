import "server-only";
import { d1All } from "@/lib/d1";
import { plusNow } from "@/lib/plus";

// What sign-in knows (accounts on D1): who is on the team, and students' names / Google pictures.
// Counts and papers come from Cloudflare D1. Cached for a minute — the team and names rarely change.
type U = { id: string; email: string | null; name: string; pic: string | null; confirmed: boolean };
let users: { at: number; list: U[] } | null = null;
export async function allUsers(): Promise<U[]> {
  if (users && Date.now() - users.at < 60_000) return users.list;
  const list: U[] = (await d1All<{ id: string; email: string; full_name: string | null; avatar_url: string | null; email_confirmed_at: string | null }>("SELECT id, email, full_name, avatar_url, email_confirmed_at FROM users"))
    .map((u) => ({ id: u.id, email: u.email, name: String(u.full_name || "").trim(), pic: u.avatar_url, confirmed: !!u.email_confirmed_at }));
  users = { at: Date.now(), list }; return list;
}

let roles: { at: number; map: Map<string, string> } | null = null;
/** user id → owner / admin / uploader / reviewer, for everyone on the team (the database's role_of). */
export async function staffRoles(): Promise<Map<string, string>> {
  if (roles && Date.now() - roles.at < 60_000) return roles.map;
  const map = new Map<string, string>();
  // the team's own rows only (a few), each matched to its account by email; owners from admins
  const [admins, team] = await Promise.all([d1All<{ user_id: string }>("SELECT user_id FROM admins"),
    d1All<{ id: string; role: string }>("SELECT u.id, t.role FROM team t JOIN users u ON u.email = lower(t.email) WHERE u.email_confirmed_at IS NOT NULL")]);
  for (const t of team) map.set(t.id, t.role);
  for (const a of admins) map.set(a.user_id, "owner");
  roles = { at: Date.now(), map }; return map;
}
export async function isAdminUser(uid: string) { return (await d1All("SELECT 1 FROM admins WHERE user_id = ?", [uid])).length > 0; }

const words = (n: string) => n.split(/\s+/).filter(Boolean);
const cap = (w: string) => w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : "";
const shortName = (n: string) => { const w = words(n); return w.length ? `${cap(w[0])}${w[1] ? ` ${w[1][0].toUpperCase()}.` : ""}` : ""; };
const GOOGLE_PIC = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//;

/** Monday 00:00 / the 1st, in India, as UTC — the leaderboard's periods. */
export function since(period: string) {
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  if (period === "week") { const d = (ist.getUTCDay() + 6) % 7; return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - d) - 5.5 * 3600_000).toISOString(); }
  if (period === "month") return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3600_000).toISOString();
  return "1970-01-01T00:00:00Z";
}
type Per = { uid: string; papers: number; helped: number; first_at: string; last_at: string };
// each period's totals, kept 5 minutes: a student's standing (Account page, the "your paper is live" pop-up) asked for all
// three on every view
const perCache = new Map<string, { at: number; rows: Promise<Per[]> }>();
function perUploader(period: string): Promise<Per[]> {
  const hit = perCache.get(period); if (hit && Date.now() - hit.at < 300_000) return hit.rows;
  const rows = readPer(period); perCache.set(period, { at: Date.now(), rows }); rows.catch(() => perCache.delete(period));
  return rows;
}
async function readPer(period: string): Promise<Per[]> {
  return d1All<Per>(`SELECT uploaded_by uid, COUNT(*) papers, COALESCE(SUM(downloads), 0) helped, MIN(created_at) first_at, MAX(created_at) last_at FROM papers
    WHERE published AND origin = 'upload' AND uploaded_by IS NOT NULL AND datetime(created_at) >= datetime(?) GROUP BY uploaded_by`, [since(period)]);
}
const ranked = <T extends { papers: number; helped: number }>(xs: T[]) => {
  const s = [...xs].sort((a, b) => b.papers - a.papers || b.helped - a.helped);
  return s.map((x, i) => ({ ...x, rank: i && s[i - 1].papers === x.papers && s[i - 1].helped === x.helped ? -1 : i + 1 })).map((x, i, a) => ({ ...x, rank: x.rank === -1 ? a.slice(0, i).reverse().find((y) => y.rank !== -1)!.rank : x.rank }));
};

export async function leaderboard(period: string, limit: number, me?: string | null) {
  const [per, staff, us, plus] = await Promise.all([perUploader(period), staffRoles(), allUsers(), plusNow()]);
  const byId = new Map(us.map((u) => [u.id, u]));
  const rows = ranked(per.filter((p) => !staff.has(p.uid) && byId.has(p.uid)))
    .sort((a, b) => b.papers - a.papers || b.helped - a.helped || a.last_at.localeCompare(b.last_at)).slice(0, Math.min(Math.max(limit, 1), 100));
  return rows.map((r) => {
    const u = byId.get(r.uid)!; const w = words(u.name);
    return { rank: r.rank, name: shortName(u.name) || "Rewind student", initials: (w[0]?.[0] || "R").toUpperCase() + (w[1]?.[0] || "").toUpperCase(),
      avatar: u.pic && GOOGLE_PIC.test(u.pic) ? u.pic : null, papers: r.papers, helped: r.helped, first_at: r.first_at, is_me: !!me && r.uid === me, ...(plus.has(r.uid) ? { plus: true } : {}) };
  });
}
export async function leaderboardSummary() {
  const [per, staff] = await Promise.all([perUploader("all"), staffRoles()]);
  const wk = new Map((await perUploader("week")).map((p) => [p.uid, p.papers]));
  const s = per.filter((p) => !staff.has(p.uid));
  return { students: s.length, papers: s.reduce((a, p) => a + p.papers, 0), week_papers: s.reduce((a, p) => a + (wk.get(p.uid) || 0), 0) };
}
/** Last month's board (India's months), for the thank-you emails: one read, on the 2nd. */
export async function lastMonth() {
  const ist = new Date(Date.now() + 5.5 * 3600_000), at = (m: number) => new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() + m, 1) - 5.5 * 3600_000), from = at(-1), mid = new Date(from.getTime() + 15 * 86400_000);
  const [per, staff] = await Promise.all([d1All<Per>(`SELECT uploaded_by uid, COUNT(*) papers, COALESCE(SUM(downloads), 0) helped, MIN(created_at) first_at, MAX(created_at) last_at FROM papers
    WHERE published AND origin = 'upload' AND uploaded_by IS NOT NULL AND datetime(created_at) >= datetime(?) AND datetime(created_at) < datetime(?) GROUP BY uploaded_by`, [from.toISOString(), at(0).toISOString()]), staffRoles()]);
  return { key: mid.toISOString().slice(0, 7), name: mid.toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" }), rows: ranked(per.filter((p) => !staff.has(p.uid))) };
}
/** The signed-in student's own standing (the database's my_upload_stats). */
export async function myUploadStats(uid: string) {
  const staff = await staffRoles(); const out: Record<string, number | null> = {};
  for (const period of ["all", "week", "month"]) {
    const all = await perUploader(period); const rows = ranked(all.filter((p) => !staff.has(p.uid)));
    // a team account is never on the public board, so it gets its paper count but no rank (it used to show "#1" above a board without it)
    const me = rows.find((r) => r.uid === uid), mine = me || all.find((p) => p.uid === uid);
    out[`papers_${period}`] = mine?.papers || 0; out[`rank_${period}`] = me?.rank ?? null; if (period === "all") out.helped = mine?.helped || 0;
  }
  out.pending = (await d1All<{ n: number }>("SELECT COUNT(*) n FROM crawl_items WHERE uploaded_by = ? AND status IN ('review','new')", [uid]))[0]?.n || 0;
  return out;
}
export async function myUploads(uid: string) {
  return (await d1All<Record<string, unknown>>(`SELECT p.id, s.name subject, COALESCE(b.name, '') body, g.name program, p.year, p.variant, p.published, p.created_at
    FROM papers p JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id
    WHERE p.uploaded_by = ? ORDER BY p.created_at DESC LIMIT 200`, [uid])).map((r) => ({ ...r, published: !!r.published }));
}
export async function topContributors(limit: number) {
  const [per, us] = await Promise.all([perUploader("all"), allUsers()]); const byId = new Map(us.map((u) => [u.id, u]));
  return per.map((p) => ({ name: shortName(byId.get(p.uid)?.name || ""), papers: p.papers })).filter((x) => x.name).sort((a, b) => b.papers - a.papers).slice(0, Math.min(Math.max(limit, 1), 50));
}
export async function uploaderFirstName(paperId: string) {
  // one paper and its uploader by key (the whole user list here was read again on every paper page)
  const r = (await d1All<{ name: string | null }>("SELECT u.full_name name FROM papers p JOIN users u ON u.id = p.uploaded_by WHERE p.id = ? AND p.published AND p.origin = 'upload'", [paperId]))[0];
  return r ? (words(String(r.name || ""))[0] || null) : null;
}
export async function searchSummary(days: number) {
  const d = Math.max(1, Math.min(days, 90));
  return d1All(`SELECT q, COUNT(*) n, SUM(results = 0) zero, SUM(results < 0) near, MAX(created_at) last_at FROM search_log WHERE datetime(created_at) > datetime('now', ?) GROUP BY q ORDER BY SUM(results <= 0) DESC, COUNT(*) DESC LIMIT 200`, [`-${d} days`]);
}
