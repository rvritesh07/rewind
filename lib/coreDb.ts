import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { d1All, d1Batch, d1One } from "@/lib/d1";
import { d1Client, type WriteEvent } from "@/lib/d1db";
import { logStaff, roleOfId } from "@/lib/roles";
import { allUsers, isAdminUser, leaderboard, leaderboardSummary, myUploadStats, myUploads, searchSummary, staffRoles, topContributors, uploaderFirstName } from "@/lib/people";

// Where Rewind's catalogue and papers are saved. CORE_ON = true: Cloudflare D1 is the home of these tables (written
// there directly, with the activity log and notifications done here instead of by Supabase triggers). Supabase keeps
// sign-in, the team list and the activity log until those move too.
export const CORE_ON = true;
export const CORE_TABLES = new Set(["categories", "bodies", "programs", "subjects", "papers", "exam_notes", "crawl_sources", "crawl_items", "search_log", "paper_catalog", "team", "team_log", "admins"]);

// ---- what Supabase triggers used to do (log_papers, log_inbox, notify_published, notify_rejected)
async function paperWhat(p: Record<string, unknown>) {
  const r = await d1One<{ s: string; g: string; b: string }>("SELECT s.name s, g.name g, COALESCE(b.short_name, b.name) b FROM subjects s JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id WHERE s.id = ?", [p.subject_id]).catch(() => null);
  return [r?.s, r ? `${r.g} · ${r.b}` : null, p.year, p.variant !== "Main exam" ? p.variant : null].filter(Boolean).join(" · ") || "a paper";
}
async function log(uid: unknown, act: string, what: string, ref: unknown) {
  await logStaff(uid ? String(uid) : null, act, what, ref ? String(ref) : null); // only team members are logged
}
async function label(p: Record<string, unknown>) {
  const r = await d1One<{ title: string; detail: string }>(`SELECT s.name title, g.name || ' · ' || COALESCE(b.short_name, b.name) || ' · ' || p.year || CASE WHEN p.variant <> 'Main exam' THEN ' · ' || p.variant ELSE '' END detail
    FROM papers p JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id WHERE p.id = ?`, [p.id]).catch(() => null);
  return { title: r?.title || null, detail: r?.detail || null };
}
async function notify(n: { user_id: string; kind: string; paper_id?: string | null; title?: string | null; detail?: string | null }) {
  const { addNotice } = await import("@/lib/pushServer");
  await addNotice(n, false).catch((e) => console.error("notice", (e as Error).message));
}
function afterWrite(actor: string | null) {
  return async (e: WriteEvent) => {
    if (e.table === "papers") {
      const before = new Map(e.before.map((r) => [r.id, r]));
      const staff = await staffRoles();
      for (const p of e.rows) {
        const old = before.get(p.id);
        const fresh = e.act === "insert" || ((e.act === "upsert") && !old);
        if (e.act === "delete") { await log(actor, "deleted", await paperWhat(p), p.id); continue; }
        let didLog = false;
        if (fresh) { await log(actor || p.uploaded_by, p.published ? "published" : "added (hidden)", await paperWhat(p), p.id); didLog = true; }
        else if (old && !!old.published !== !!p.published) { await log(actor, p.published ? "published" : "hid", await paperWhat(p), p.id); didLog = true; }
        else if (old && ["subject_id", "year", "variant", "language"].some((k) => old[k] !== p[k])) await log(actor, "edited", await paperWhat(p), p.id);
        void didLog;
        // "Your paper is published" for a student's own upload, when it goes live
        const wentLive = p.published && (fresh || (old && !old.published) || (e.act === "upsert" && !old));
        if (wentLive && p.uploaded_by && p.origin === "upload" && !staff.has(String(p.uploaded_by))) await notify({ user_id: String(p.uploaded_by), kind: "published", paper_id: String(p.id), ...await label(p) });
      }
    }
    if (e.table === "team") { // the team list (owner only): who was added, removed or given a new role
      if (e.act === "delete") for (const m of e.rows) await log(actor, "removed from team", String(m.email), null);
      else if (e.act === "update") { const old = new Map(e.before.map((r) => [r.email, r])); for (const m of e.rows) await log(actor, "changed role", `${m.email}: ${old.get(m.email)?.role} → ${m.role}`, null); }
      else for (const m of e.rows) await log(actor, "added to team", `${m.email} as ${m.role}`, null);
    }
    if (e.table === "crawl_items" && e.act === "update") {
      const before = new Map(e.before.map((r) => [r.id, r]));
      for (const it of e.rows) {
        const old = before.get(it.id);
        if (it.status !== "rejected" || !old || old.status === "rejected") continue;
        const sug = (it.suggested || {}) as { subject_name?: string };
        await log(actor, "rejected", String(sug.subject_name || it.link_text || it.entry || "an Inbox item"), it.id);
        if (it.uploaded_by && !(await isAdminUser(String(it.uploaded_by)))) await notify({ user_id: String(it.uploaded_by), kind: "rejected", title: String(sug.subject_name || it.link_text || "Your paper") });
      }
    }
  };
}
const wantsBefore = (t: string) => t === "papers" || t === "crawl_items" || t === "team";

/** The D1 query client, acting for `actor` (the signed-in team member, for the activity log). */
export function d1For(actor: string | null = null) {
  return d1Client((stmts, touch) => d1Batch(stmts, touch), { wantsBefore, after: afterWrite(actor) });
}

// ---- functions that read papers (they were Supabase SQL functions)
type Args = Record<string, unknown>;
const RPC: Record<string, (a: Args, actor: string | null) => Promise<unknown>> = {
  increment_download: async (a) => { await d1Batch([{ sql: "UPDATE papers SET downloads = downloads + 1 WHERE id = ? AND published", params: [a.pid] }]); return null; },
  leaderboard_v2: (a, me) => leaderboard(String(a.p_period || "all"), Number(a.p_limit) || 50, me),
  leaderboard: (a, me) => leaderboard(String(a.p_period || "all"), Number(a.p_limit) || 50, me),
  leaderboard_summary: async () => [await leaderboardSummary()],
  paper_uploader: (a) => uploaderFirstName(String(a.p_id)),
  top_contributors: (a) => topContributors(Number(a.p_limit) || 10),
  search_summary: (a) => searchSummary(Number(a.p_days) || 14),
  my_upload_stats: async (_a, me) => (me ? [await myUploadStats(me)] : []),
  my_uploads: async (_a, me) => (me ? myUploads(me) : []),
  my_role: (_a, me) => roleOfId(me),
  is_admin: async (_a, me) => { const r = await roleOfId(me); return r === "owner" || r === "admin"; },
  team_joined: async (_a, me) => {
    const r = await roleOfId(me); if (r !== "owner" && r !== "admin") return [];
    const [team, us] = await Promise.all([d1All<{ email: string }>("SELECT email FROM team"), allUsers()]);
    const ok = new Set(us.filter((u) => u.confirmed && u.email).map((u) => u.email)); return team.map((t) => ({ email: t.email, joined: ok.has(t.email) }));
  },
};
export const hasCoreRpc = (name: string) => CORE_ON && name in RPC;
export async function coreRpc(name: string, args: Args, actor: string | null) {
  try { return { data: await RPC[name](args || {}, actor), error: null }; }
  catch (e) { return { data: null, error: { message: (e as Error).message } }; }
}

// Everything Rewind keeps is on D1 now; asking for anything else is a mistake in the code, so it fails loudly.
const NOWHERE = new Proxy({}, { get: (_t, p) => (p === "then" ? undefined : () => { throw new Error(`not on Cloudflare: ${String(p)}`); }) }) as unknown as SupabaseClient;
/**
 * A drop-in for the old Supabase service client: the tables and functions above, all on D1.
 * `actor` = who is doing it, for the activity log. (Jobs may still pass their own `base` for anything else.)
 */
export function coreClient(actor: string | null = null, base: SupabaseClient = NOWHERE): SupabaseClient {
  if (!CORE_ON) return base;
  const d1 = d1For(actor);
  return new Proxy(base, {
    get(target, prop, recv) {
      if (prop === "from") return (t: string) => (CORE_TABLES.has(t) ? d1.from(t) : target.from(t));
      if (prop === "rpc") return (name: string, args?: Args) => (name in RPC ? coreRpc(name, args || {}, actor) : target.rpc(name, args));
      return Reflect.get(target, prop, recv);
    },
  }) as SupabaseClient;
}
