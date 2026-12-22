import "server-only";
import { d1All, d1One, d1Run } from "@/lib/d1";
import { OPT, mailOn, sendEmail } from "@/lib/mail";
import { BANS } from "@/lib/bans";
import { weekly } from "@/lib/emailTemplates";
import { EMPTY, markSent, pick, type MailState } from "@/lib/mailFeed";
import { dailyPush } from "@/lib/pushServer";

// What Rewind sends on its own: one notification a day to everyone who has them on (lib/pushServer), and one email a
// week to everyone with an account, whether or not they have notifications on. Wording and posters: lib/voice; which email, and
// what the admin deleted or made: lib/mailFeed, kept as one row of d1_meta.

const PER_RUN = 200; // a Worker may only make so many calls in one go; the timer comes back for the rest (workers/data/src/daily.ts)
type To = { id: string; email: string; full_name: string | null };
const today = () => new Date().toISOString().slice(0, 10), weekId = () => `weekly-${today()}`; // one email a day at most, whichever it is
export async function mailState(): Promise<MailState> { const r = await d1One<{ v: string }>("SELECT v FROM d1_meta WHERE k = 'mails'"); return r ? { ...EMPTY, ...(JSON.parse(r.v) as MailState) } : EMPTY; }
// shortcut: the whole list is one row, so two admins saving in the same second lose one change; fine for a small team
export const saveMails = (s: MailState) => d1Run("INSERT INTO d1_meta (k, v) VALUES ('mails', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", [JSON.stringify(s)]);
/** Who this week's email still has to reach: confirmed addresses, not unsubscribed, not suspended, not sent already. */
export async function weekTo(limit = 1e9): Promise<To[]> {
  await d1Run(OPT); await d1Run(BANS);
  return d1All<To>(`SELECT id, email, full_name FROM users WHERE email_confirmed_at IS NOT NULL
    AND lower(email) NOT IN (SELECT email FROM mail_optout) AND id NOT IN (SELECT user_id FROM user_bans WHERE datetime(until) > datetime('now'))
    AND id NOT IN (SELECT user_id FROM announcement_log WHERE announcement_id = ?) ORDER BY id LIMIT ?`, [weekId(), limit]);
}

/** An email to every account: `id` from the feed, or whichever is next. `only`: one account, for an admin's test (it can
 *  be repeated and leaves no record). Up to PER_RUN a call; `more` says to call again. */
export async function weeklyEmail(o: { id?: string; only?: string } = {}): Promise<{ sent?: number; outcomes?: Record<string, number>; more?: boolean; error?: string }> {
  if (!mailOn()) return { error: "Email isn't set up." };
  const { only } = o, s = await mailState(), w = pick(s, today(), o.id);
  if (!w) return o.id ? { error: "That email was deleted." } : { sent: 0 }; // every email deleted: nothing goes out
  const all = only ? await d1All<To>("SELECT id, email, full_name FROM users WHERE id = ?", [only]) : await weekTo(PER_RUN + 1);
  const list = all.slice(0, PER_RUN), id = weekId(); let sent = 0; const outcomes: Record<string, number> = {};
  for (let i = 0; i < list.length; i += 5) await Promise.all(list.slice(i, i + 5).map(async (u) => {
    const r = await sendEmail(u.email, weekly(w, { name: u.full_name }), true).catch((e) => `failed: ${(e as Error).message}`);
    outcomes[r] = (outcomes[r] || 0) + 1; if (r === "sent") sent++;
    // a dead address is recorded too, so it isn't tried again this week; a failure isn't, so the next run retries it
    if (!only && !r.startsWith("failed")) await d1Run("INSERT OR IGNORE INTO announcement_log (announcement_id, user_id) VALUES (?, ?)", [id, u.id]);
  }));
  if (!only && sent) await saveMails(markSent(await mailState(), w.id, today())); // read again: the feed may have changed meanwhile
  const failed = Object.keys(outcomes).find((k) => k.startsWith("failed"));
  return { sent, outcomes, more: all.length > PER_RUN || undefined, error: list.length && !sent && failed ? failed : undefined };
}

/** One timer call a day: the notification always, the email on `emailDay` (0 = Sunday, IST). */
export async function runDigest(emailDay = 0) {
  const ist = new Date(Date.now() + 5.5 * 3600_000); // the timer runs in UTC; students read it in IST
  const push = await dailyPush().catch((e) => ({ error: (e as Error).message }));
  const email = ist.getUTCDay() === emailDay ? await weeklyEmail().catch((e) => ({ error: (e as Error).message })) : { skipped: "not the email day" };
  return { push, email };
}
