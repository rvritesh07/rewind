import "server-only";
import { d1All, d1One, d1Run } from "@/lib/d1";
import { OPT, mailOn, sendEmail } from "@/lib/mail";
import { BANS } from "@/lib/bans";
import { weekly } from "@/lib/emailTemplates";
import { EMPTY, markSent, pick, runDay, type MailState } from "@/lib/mailFeed";
import { dailyPush } from "@/lib/pushServer";

// What Rewind sends on its own: one notification a day to everyone who has them on (lib/pushServer), and one email a
// week to everyone with an account, whether or not they have notifications on. Wording and posters: lib/voice; which email, and
// what the admin deleted or made: lib/mailFeed, kept as one row of d1_meta.

// Cloudflare lets an account send so many emails a day (it hit the limit at about 235 on 23 Dec 2026), and sign-in codes
// come out of the same number, so a big send must leave room for them. The rest go out on the following days.
// shortcut: a fixed number, raise it when Cloudflare raises the limit (above ~300 a Worker needs several calls per run)
const A_DAY = 150;
type To = { id: string; email: string; full_name: string | null };
const today = () => new Date().toISOString().slice(0, 10), dayAgo = () => new Date(Date.now() - 20 * 3600_000).toISOString(); // 20 hours, so the same time tomorrow is a new day
export async function mailState(): Promise<MailState> { const r = await d1One<{ v: string }>("SELECT v FROM d1_meta WHERE k = 'mails'"); return r ? { ...EMPTY, ...(JSON.parse(r.v) as MailState) } : EMPTY; }
// shortcut: the whole list is one row, so two admins saving in the same second lose one change; fine for a small team
export const saveMails = (s: MailState) => d1Run("INSERT INTO d1_meta (k, v) VALUES ('mails', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", [JSON.stringify(s)]);
/** Who the run that began on `began` still has to reach: confirmed addresses, not unsubscribed, not suspended, not sent
 *  this one already, and no other email of ours in the last day. */
export async function weekTo(began = today()): Promise<To[]> {
  await d1Run(OPT); await d1Run(BANS);
  return d1All<To>(`SELECT id, email, full_name FROM users WHERE email_confirmed_at IS NOT NULL
    AND lower(email) NOT IN (SELECT email FROM mail_optout) AND id NOT IN (SELECT user_id FROM user_bans WHERE datetime(until) > datetime('now'))
    AND id NOT IN (SELECT user_id FROM announcement_log WHERE announcement_id = ? OR (announcement_id GLOB 'weekly-*' AND sent_at >= ?)) ORDER BY id`, [`weekly-${began}`, dayAgo()]);
}

/** An email to every account: `id` from the feed, or whichever is next. `only`: one account, for an admin's test (it can
 *  be repeated and leaves no record). `left`: how many are still to come, because the day's limit was reached. */
export async function weeklyEmail(o: { id?: string; only?: string } = {}): Promise<{ sent?: number; left?: number; outcomes?: Record<string, number>; error?: string }> {
  if (!mailOn()) return { error: "Email isn't set up." };
  const { only } = o, s = await mailState(), w = pick(s, today(), o.id);
  if (!w) return o.id ? { error: "That email was deleted." } : { sent: 0 }; // every email deleted: nothing goes out
  const began = runDay(s, w.id, today());
  const all = only ? await d1All<To>("SELECT id, email, full_name FROM users WHERE id = ?", [only]) : await weekTo(began);
  const room = only ? 1 : A_DAY - ((await d1One<{ n: number }>("SELECT COUNT(*) n FROM announcement_log WHERE announcement_id GLOB 'weekly-*' AND sent_at >= ?", [dayAgo()]))?.n ?? 0);
  const list = all.slice(0, Math.max(0, room)); let sent = 0, done = 0, full = false; const outcomes: Record<string, number> = {};
  for (let i = 0; i < list.length && !full; i += 5) await Promise.all(list.slice(i, i + 5).map(async (u) => {
    const r = await sendEmail(u.email, weekly(w, { name: u.full_name }), true).catch((e) => `failed: ${(e as Error).message}`);
    if (r.includes("E_DAILY_LIMIT")) { full = true; if (!only) return; } // Cloudflare's own limit: stop, the next run carries on
    outcomes[r] = (outcomes[r] || 0) + 1; if (r === "sent") sent++;
    // a dead address is recorded too, so it isn't tried again this week; a failure isn't, so the next run retries it
    if (!r.startsWith("failed")) { done++; if (!only) await d1Run("INSERT OR IGNORE INTO announcement_log (announcement_id, user_id) VALUES (?, ?)", [`weekly-${began}`, u.id]); }
  }));
  if (!only && sent) await saveMails(markSent(await mailState(), w.id, today())); // read again: the feed may have changed meanwhile
  const failed = Object.keys(outcomes).find((k) => k.startsWith("failed"));
  return { sent, left: only ? 0 : all.length - done, outcomes, error: list.length && !sent && failed ? failed : undefined };
}

/** One timer call a day: the notification always, the email on `emailDay` (0 = Sunday, IST), and on the days after it
 *  whoever the day's limit left out. */
export async function runDigest(emailDay = 0) {
  const ist = new Date(Date.now() + 5.5 * 3600_000); // the timer runs in UTC; students read it in IST
  const push = await dailyPush().catch((e) => ({ error: (e as Error).message }));
  const s = await mailState().catch(() => EMPTY), going = s.run && runDay(s, s.run.id, today()) === s.run.day && !s.gone.includes(s.run.id) ? s.run.id : null;
  const email = ist.getUTCDay() === emailDay || going ? await weeklyEmail(ist.getUTCDay() === emailDay ? {} : { id: going! }).catch((e) => ({ error: (e as Error).message })) : { skipped: "not the email day" };
  return { push, email };
}
