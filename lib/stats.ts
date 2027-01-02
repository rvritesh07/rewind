import "server-only";
import { unstable_cache } from "next/cache";
import { D1_DAILY_READS, D1_DAILY_WRITES, d1All, d1Batch } from "@/lib/d1";
import { FREE, istDay } from "@/lib/passRule";
import { VISITS_TABLE } from "@/lib/visits";

// The numbers behind the admin's Home and Analytics. Grouped inside the database, so few rows travel, and Analytics is
// kept for an hour: a look costs a few thousand rows read at most, out of 25 billion a month in the plan.
type Rows = Record<string, unknown>[];
type Q = { sql: string; params?: unknown[] };
/** Runs each on its own: one table that isn't there yet gives [] and never takes the page down. */
async function each<K extends string>(qs: Record<K, Q>): Promise<Record<K, Rows>> {
  const ks = Object.keys(qs) as K[];
  const all = await d1Batch(ks.map((k) => qs[k])).catch(() => null); // together: one trip
  if (all) return Object.fromEntries(ks.map((k, i) => [k, all[i]])) as Record<K, Rows>;
  return Object.fromEntries(await Promise.all(ks.map(async (k) => [k, await d1All(qs[k].sql, qs[k].params).catch((e) => { console.error("stats", k, (e as Error).message); return []; })]))) as Record<K, Rows>;
}
const DAY = 86400_000, back = (n: number) => istDay(Date.now() - n * DAY);
/** The start of an India day as the UTC time the tables keep. */
const utc = (day: string) => new Date(Date.parse(`${day}T00:00:00+05:30`)).toISOString();
const IST = (c: string) => `date(${c}, '+330 minutes')`;
const PAID = "COALESCE(test, 0) = 0 AND COALESCE(refunded, 0) = 0";

export async function homeNumbers(full: boolean) {
  const today = back(0), yday = back(1);
  const r = await each({
    requests: { sql: "SELECT COUNT(*) n FROM paper_requests WHERE status = 'open'" },
    // the index is named: left to itself the database reads every waiting paper (54,000) to find the few sent in
    uploads: { sql: "SELECT COUNT(*) n FROM crawl_items INDEXED BY crawl_items_uploader WHERE uploaded_by > '' AND status = 'review' AND uploaded_by NOT IN (SELECT user_id FROM admins)" },
    found: { sql: "SELECT COUNT(*) n FROM (SELECT 1 FROM crawl_items WHERE status = 'review' LIMIT 1000)" },
    ...(full ? {
      held: { sql: "SELECT (SELECT COUNT(*) FROM post_comments WHERE status = 'held') + (SELECT COUNT(*) FROM posts WHERE ready AND status = 'draft') n" },
      feedback: { sql: "SELECT COUNT(*) n FROM feedback WHERE kind IN ('paper', 'star') AND score < 4 AND NOT (kind = 'paper' AND score > 0) AND (reason IS NOT NULL OR note IS NOT NULL) AND done IS NULL" },
      visits: { sql: "SELECT day d, SUM(n) n FROM visits WHERE day >= ? AND kind = 'who' GROUP BY day", params: [yday] },
      users: { sql: `SELECT ${IST("created_at")} d, COUNT(*) n FROM users WHERE created_at >= ? GROUP BY 1`, params: [utc(yday)] },
      dl: { sql: "SELECT day d, COUNT(*) n FROM passes WHERE kind = 'dl' AND day >= ? GROUP BY day", params: [yday] },
      pay: { sql: `SELECT ${IST("at")} d, SUM(amount) n FROM plus_pay WHERE at >= ? AND ${PAID} GROUP BY 1`, params: [utc(yday).slice(0, 19).replace("T", " ")] },
      counting: { sql: "SELECT MIN(day) d FROM visits" },
    } : {}),
  } as Record<string, Q>);
  const n = (k: string) => Number(r[k]?.[0]?.n || 0), pair = (k: string) => [today, yday].map((d) => Number(r[k]?.find((x) => x.d === d)?.n || 0)) as [number, number];
  return { need: { requests: n("requests"), uploads: n("uploads"), found: n("found"), held: n("held"), feedback: n("feedback") },
    ...(full ? { today: { visitors: pair("visits"), signups: pair("users"), downloads: pair("dl"), paid: pair("pay") }, counting: (r.counting?.[0]?.d as string) || null } : {}) };
}
export type HomeNumbers = Awaited<ReturnType<typeof homeNumbers>>;

const compute = async (days: number) => {
  const since = back(days - 1), prev = back(days * 2 - 1), S = utc(since), P = utc(prev), sp = (t: string) => t.slice(0, 19).replace("T", " "), lim = FREE.dl;
  const PAPER = "FROM passes a JOIN papers p ON p.id = a.paper_id JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id WHERE a.kind = 'dl' AND a.day >= ?";
  // a student's downloads per day, and the students who used up a day's free ones
  const HIT = `WITH d AS (SELECT a.who, a.day, COUNT(*) c, COUNT(DISTINCT p.subject_id) s FROM passes a JOIN papers p ON p.id = a.paper_id WHERE a.kind = 'dl' AND a.day >= ? GROUP BY a.who, a.day),
    h AS (SELECT who, MIN(day) first, MAX(day) last, COUNT(*) days, SUM(s = 1) one FROM d WHERE c >= ${lim} GROUP BY who)`;
  // the site check looks up "physics" to see that search works, so that word says nothing about students
  const ASKED = "created_at >= ? AND q <> 'physics'";
  const r = await each({
    visits: { sql: "SELECT day d, kind, k, n FROM visits WHERE day >= ? AND kind NOT IN ('page')", params: [prev] },
    views: { sql: "SELECT day d, SUM(n) n FROM visits WHERE day >= ? AND kind = 'page' GROUP BY day", params: [prev] },
    pages: { sql: "SELECT k, SUM(n) n FROM visits WHERE day >= ? AND kind = 'page' AND k NOT LIKE '/paper/%' GROUP BY k ORDER BY n DESC LIMIT 12", params: [since] },
    signups: { sql: `SELECT ${IST("created_at")} d, COUNT(*) n FROM users WHERE created_at >= ? GROUP BY 1`, params: [P] },
    dl: { sql: "SELECT day d, COUNT(*) n, COUNT(DISTINCT who) u FROM passes WHERE kind = 'dl' AND day >= ? GROUP BY day", params: [prev] },
    dlers: { sql: "SELECT COUNT(DISTINCT who) n FROM passes WHERE kind = 'dl' AND day >= ?", params: [since] },
    revi: { sql: "SELECT COUNT(DISTINCT who) n FROM passes WHERE kind = 'revi' AND day >= ?", params: [since] },
    hit: { sql: `${HIT} SELECT COUNT(*) students, SUM(days) times, SUM(one) one, SUM(first < ?) could, SUM(EXISTS (SELECT 1 FROM d WHERE d.who = h.who AND d.day > h.first)) back, SUM(EXISTS (SELECT 1 FROM plus_pay x WHERE x.user_id = substr(h.who, 3) AND ${PAID})) paid FROM h`, params: [since, back(0)] },
    hitDays: { sql: `${HIT} SELECT day d, COUNT(*) n FROM d WHERE c >= ${lim} GROUP BY day`, params: [since] },
    hitWho: { sql: `${HIT} SELECT h.days, h.last, u.full_name name, u.email FROM h JOIN users u ON u.id = substr(h.who, 3) ORDER BY h.days DESC, h.last DESC LIMIT 8`, params: [since] },
    classes: { sql: `SELECT COALESCE(b.short_name, b.name) || ' · ' || g.name k, COUNT(*) n ${PAPER} GROUP BY g.id ORDER BY n DESC LIMIT 8`, params: [since] },
    subjects: { sql: `SELECT s.name || ' · ' || COALESCE(b.short_name, b.name) || ' ' || g.name k, COUNT(*) n ${PAPER} GROUP BY s.id ORDER BY n DESC LIMIT 10`, params: [since] },
    papers: { sql: `SELECT p.id, s.name || ' ' || p.year || ' · ' || COALESCE(b.short_name, b.name) || ' ' || g.name k, COUNT(*) n ${PAPER} GROUP BY p.id ORDER BY n DESC LIMIT 10`, params: [since] },
    years: { sql: `SELECT p.year k, COUNT(*) n ${PAPER} GROUP BY p.year ORDER BY p.year DESC LIMIT 10`, params: [since] },
    searches: { sql: `SELECT ${IST("created_at")} d, COUNT(*) n, SUM(results = 0) zero FROM search_log WHERE ${ASKED} GROUP BY 1`, params: [P] },
    missing: { sql: `SELECT q k, COUNT(*) n FROM search_log WHERE ${ASKED} AND results <= 0 GROUP BY q ORDER BY n DESC LIMIT 10`, params: [S] },
    requests: { sql: `SELECT ${IST("created_at")} d, COUNT(*) n FROM paper_requests WHERE created_at >= ? GROUP BY 1`, params: [P] },
    asked: { sql: "SELECT subject || ' · ' || body || COALESCE(' ' || course, '') k, COUNT(*) n FROM paper_requests WHERE created_at >= ? GROUP BY lower(subject), lower(body), lower(course) ORDER BY n DESC LIMIT 8", params: [S] },
    saved: { sql: `SELECT ${IST("created_at")} d, COUNT(*) n FROM saved_papers WHERE created_at >= ? GROUP BY 1`, params: [P] },
    pay: { sql: `SELECT ${IST("at")} d, SUM(amount) n, COUNT(*) c FROM plus_pay WHERE at >= ? AND ${PAID} GROUP BY 1`, params: [sp(P)] },
    people: { sql: "SELECT COUNT(*) n, SUM(last_sign_in_at >= ?) active FROM users", params: [S] },
    plus: { sql: "SELECT COUNT(*) n FROM plus WHERE until > ? AND COALESCE(test, 0) = 0", params: [new Date().toISOString()] },
    phones: { sql: "SELECT COUNT(DISTINCT user_id) n FROM push_subs" },
    mood: { sql: "SELECT kind, SUM(CASE WHEN kind = 'star' THEN score ELSE score > 0 END) s, COUNT(*) n FROM feedback WHERE kind IN ('paper', 'star') AND at >= ? GROUP BY kind", params: [S] },
    sent: { sql: "SELECT title, reached, opened, sent_at at FROM announcements WHERE status = 'sent' ORDER BY sent_at DESC LIMIT 5" },
    usage: { sql: "SELECT day d, SUM(reads) n, SUM(writes) w FROM d1_usage WHERE day >= ? GROUP BY day", params: [back(30)] },
    began: { sql: "SELECT (SELECT MIN(day) FROM visits) visits, (SELECT MIN(day) FROM passes) dl" },
  });
  return { days, since, prev, limit: lim, at: new Date().toISOString(), max: { reads: D1_DAILY_READS, writes: D1_DAILY_WRITES }, ...r };
};
export type Stats = Awaited<ReturnType<typeof compute>>;
export const RANGES = [7, 30, 90] as const;
/** days: 7, 30 or 90. Worked out at most once an hour (tag "stats": the Refresh button). */
export const getStats = (days: (typeof RANGES)[number]) => unstable_cache(async () => {
  await d1Batch([{ sql: VISITS_TABLE }]).catch(() => {}); // before the first visit is counted
  return compute(days);
}, ["admin-stats-v1", String(days)], { revalidate: 3600, tags: ["stats"] })();
