import "server-only";
import { d1All, d1One, d1Run } from "@/lib/d1";
import { OPT, mailOn, mailUser, once, sendEmail } from "@/lib/mail";
import { BANS } from "@/lib/bans";
import { finishSignup, heroMonth, weekly } from "@/lib/emailTemplates";
import { EMAIL_DAYS, EMPTY, dated, markSent, pick, runDay, type MailState } from "@/lib/mailFeed";
import { plusFailures, plusRefunds, plusReminders } from "@/lib/plus";
import { lastMonth } from "@/lib/people";
import { dailyPush } from "@/lib/pushServer";
import { writeAhead } from "@/lib/mailWriter";
import { tellOwner } from "@/lib/tellOwner";

// What Rewind sends on its own: one notification a day to everyone who has them on (lib/pushServer), and two emails a
// week (Sunday and Wednesday) to everyone with an account, whether or not they have notifications on; one with a day of its
// own (New Year) goes that morning. New ones write themselves (lib/mailWriter).
// Also the reminders that depend on the date: Plus, failed payments, last month's uploaders. Wording and posters: lib/voice; which email, and
// what the admin deleted or made: lib/mailFeed, kept as one row of d1_meta.

// shortcut: everyone in one go. Cloudflare allows 1,000 emails a day (since 24 Dec 2026) and sign-in codes share them, so ask
// for more as the confirmed accounts near 900. Past the limit a send stops, and the next days carry on with the rest.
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
  const began = w.on || runDay(s, w.id, today()); // a dated one is always the same run, so sent early by hand it isn't repeated on the day
  const all = only ? await d1All<To>("SELECT id, email, full_name FROM users WHERE id = ?", [only]) : await weekTo(began);
  let sent = 0, done = 0, full = false; const outcomes: Record<string, number> = {};
  for (let i = 0; i < all.length && !full; i += 5) await Promise.all(all.slice(i, i + 5).map(async (u) => {
    const r = await sendEmail(u.email, weekly(w, { name: u.full_name }), true).catch((e) => `failed: ${(e as Error).message}`);
    if (r.includes("E_DAILY_LIMIT")) { full = true; if (!only) return; } // Cloudflare's own limit: stop, the next run carries on
    outcomes[r] = (outcomes[r] || 0) + 1; if (r === "sent") sent++;
    // a dead address is recorded too, so it isn't tried again this week; a failure isn't, so the next run retries it
    if (!r.startsWith("failed")) { done++; if (!only) await d1Run("INSERT OR IGNORE INTO announcement_log (announcement_id, user_id) VALUES (?, ?)", [`weekly-${began}`, u.id]); }
  }));
  if (!only && sent && !w.on) await saveMails(markSent(await mailState(), w.id, today())); // read again: the feed may have changed meanwhile
  const failed = Object.keys(outcomes).find((k) => k.startsWith("failed"));
  return { sent, left: only ? 0 : all.length - done, outcomes, error: all.length && !sent && failed ? failed : undefined };
}

/** One timer call a day (5.30pm in India): the notification and the reminders always, the email on its days, and on the
 *  days after one, whoever the day's limit left out. */
export async function runDigest() {
  const ist = new Date(Date.now() + 5.5 * 3600_000), day = EMAIL_DAYS.includes(ist.getUTCDay()); // the timer runs in UTC; students read it in IST
  const err = (e: unknown) => ({ error: (e as Error).message });
  const push = await dailyPush().catch(err);
  const plus = await plusReminders().catch(err), failed = await plusFailures().catch(err), refunds = await plusRefunds().catch(err), unconfirmed = await remindUnconfirmed().catch(err), heroes = ist.getUTCDate() === 2 ? await monthHeroes().catch(err) : undefined;
  const s = await mailState().catch(() => EMPTY), going = s.run && runDay(s, s.run.id, today()) === s.run.day && !s.gone.includes(s.run.id) ? s.run.id : null;
  const email = day || going ? await weeklyEmail(day ? {} : { id: going! }).catch(err) : { skipped: "not an email day" };
  const wrote = await writeAhead(mailState, saveMails, tellOwner).catch(err);
  return { push, plus, failed, refunds, unconfirmed, heroes, email, wrote };
}
/** The morning call (8.30am in India): the email with today's date on it, if there is one. */
export async function runOccasion() {
  const day = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10), w = dated(await mailState(), day)[0];
  return { push: { students: 0 }, email: w?.on === day ? await weeklyEmail({ id: w.id }) : { skipped: "nothing dated today" } };
}
/** Yesterday's sign-ups whose email was never confirmed: one reminder each, ever. Two days back, so a day the timer
 *  missed is made up for; older ones are left alone. */
export async function remindUnconfirmed(now = Date.now()) {
  if (!mailOn()) return 0; await d1Run(OPT);
  const at = (h: number) => new Date(now - h * 3600_000).toISOString(); let n = 0;
  const rows = await d1All<{ id: string }>("SELECT id FROM users WHERE email_confirmed_at IS NULL AND created_at >= ? AND created_at < ? AND lower(email) NOT IN (SELECT email FROM mail_optout) LIMIT 100", [at(48), at(12)]);
  for (const r of rows) if (await once("finish-signup", r.id)) { await mailUser(r.id, (name) => finishSignup({ name })); n++; }
  return n;
}
/** On the 2nd: a thank you to everyone whose papers went live last month, once each. */
async function monthHeroes() {
  const { key, name: month, rows } = await lastMonth(); let n = 0;
  for (const r of rows) if (await once(`hero-${key}`, r.uid)) { await mailUser(r.uid, (name) => heroMonth({ name, month, papers: r.papers, helped: r.helped, rank: r.rank })); n++; }
  return n;
}
