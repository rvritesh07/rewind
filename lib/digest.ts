import "server-only";
import { d1All, d1Run, marks } from "@/lib/d1";
import { mailUser } from "@/lib/mail";
import { weeklyPapers } from "@/lib/emailTemplates";
import { dailyPush } from "@/lib/pushServer";

// What Rewind sends on its own: a notification on the days there is something to say, and one email a week.
// Both are built from the courses a student actually follows — the ones they have saved a paper from or uploaded to —
// so neither can turn into filler. The notification's "one a day" is enforced in lib/pushServer (announcement_log,
// shared with the admin's own announcements); the email goes out on one day a week and skips anyone with nothing new.

type WeekRow = { user_id: string; program: string; body: string; n: number };

/** Each student's new published papers over the last `days`, per course they follow. */
export async function weekPicks(days = 7): Promise<WeekRow[]> {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  return d1All<WeekRow>(
    `WITH mine AS (
       SELECT DISTINCT x.uid user_id, g.id program_id
       FROM (SELECT user_id uid, paper_id pid FROM saved_papers UNION SELECT uploaded_by, id FROM papers WHERE origin = 'upload' AND published AND uploaded_by IS NOT NULL) x
       JOIN papers p ON p.id = x.pid JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id
       WHERE x.uid IS NOT NULL
     ), fresh AS (
       SELECT g.id program_id, g.name program, COALESCE(b.short_name, b.name) body, COUNT(*) n
       FROM papers p JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id
       WHERE p.published AND datetime(p.created_at) >= datetime(?) GROUP BY g.id
     )
     SELECT m.user_id, f.program, f.body, f.n FROM mine m JOIN fresh f ON f.program_id = m.program_id
     ORDER BY m.user_id, f.n DESC`,
    [since],
  );
}

/** One student, one email: their courses busiest first, at most six listed, and the real total across all of them. */
export function groupWeek(rows: WeekRow[]) {
  const byUser = new Map<string, WeekRow[]>();
  for (const r of rows) { const l = byUser.get(r.user_id) || []; l.push(r); byUser.set(r.user_id, l); }
  for (const l of byUser.values()) l.sort((a, b) => b.n - a.n);
  return byUser;
}
/** What one student's email says: the total counts every course, the list shows the six busiest. */
export function weekLines(list: WeekRow[]) {
  const top = list.slice(0, 6);
  return { total: list.reduce((a, r) => a + r.n, 0), rows: top.map((r) => [`${r.program} · ${r.body}`, String(r.n)] as [string, string]), top: top[0] ? `${top[0].program} · ${top[0].body}` : null };
}

/** The weekly email. Students with nothing new hear nothing; unsubscribes are handled by sendEmail. */
export async function weeklyEmail(days = 7, only?: string) {
  const everyone = groupWeek(await weekPicks(days));
  let byUser = only ? new Map(everyone.has(only) ? [[only, everyone.get(only)!]] : []) : everyone;
  // same as the notification: an admin's test must show the real email even in a week with nothing new
  if (only && !byUser.size) byUser = new Map([[only, [
    { user_id: only, program: "BCA", body: "SKMU", n: 9 }, { user_id: only, program: "B.Sc Botany", body: "MGU", n: 6 }, { user_id: only, program: "BA Economics", body: "RU", n: 4 },
  ]]]);
  // one send per student per week, even if the cron fires twice or a run is retried after failing part-way
  const id = `weekly-${new Date().toISOString().slice(0, 10)}`;
  const ids = [...byUser.keys()]; const already = new Set<string>();
  if (!only) for (let i = 0; i < ids.length; i += 90) { // a test run is meant to be repeatable
    const part = ids.slice(i, i + 90);
    (await d1All<{ user_id: string }>(`SELECT user_id FROM announcement_log WHERE announcement_id = ? AND user_id IN (${marks(part)})`, [id, ...part])).forEach((r) => already.add(r.user_id));
  }
  let sent = 0; const outcomes: Record<string, number> = {};
  for (const [uid, list] of byUser) {
    if (already.has(uid)) continue;
    // mailUser never throws, so count what it actually did — "sent" used to be counted even when nothing went out
    const r = await mailUser(uid, (name) => weeklyPapers({ name, ...weekLines(list) }));
    outcomes[r] = (outcomes[r] || 0) + 1;
    if (r !== "sent") continue;
    if (!only) await d1Run("INSERT OR IGNORE INTO announcement_log (announcement_id, user_id) VALUES (?, ?)", [id, uid]);
    sent++;
  }
  return { sent, students: byUser.size, skipped: already.size, outcomes };
}

/** One cron call a day: the notification always, the email on `emailDay` (0 = Sunday, IST). */
export async function runDigest(emailDay = 0) {
  const ist = new Date(Date.now() + 5.5 * 3600_000); // the cron runs in UTC; students read it in IST
  const push = await dailyPush().catch((e) => ({ error: (e as Error).message }));
  const email = ist.getUTCDay() === emailDay ? await weeklyEmail().catch((e) => ({ error: (e as Error).message })) : { skipped: "not the email day" };
  return { push, email };
}
