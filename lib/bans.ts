// Suspended accounts (Admin → Students & Plus). The usual industry pattern (Discord, Reddit, Instagram): a suspension
// for a set time or until it's lifted; while it lasts the student can't sign in and every session they already have
// stops working at once; they're told until when, and the team keeps a private note of why. Team accounts can't be
// suspended. Sessions are signed tokens checked without the database, so claimsOf (lib/auth) asks banOf on each
// signed-in request: one primary-key read, remembered for a minute per server copy.
import { d1One, d1Run } from "@/lib/d1";

export const BANS = "CREATE TABLE IF NOT EXISTS user_bans (user_id TEXT PRIMARY KEY, until TEXT NOT NULL, reason TEXT, by_id TEXT, at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))";
export const FOREVER = "9999-12-31T00:00:00.000Z";
export const LENGTHS = { "1d": 1, "7d": 7, "30d": 30, forever: 0 } as const;
export type Length = keyof typeof LENGTHS;

/** When a suspension of `len` that starts `now` ends (FOREVER = until someone lifts it). */
export const untilFor = (len: Length, now = Date.now()) => (LENGTHS[len] ? new Date(now + LENGTHS[len] * 86_400_000).toISOString() : FOREVER);

// shortcut: a lifted or new suspension reaches other server copies within a minute; fine for a handful of bans
const seen = new Map<string, { at: number; until: string | null }>();
/** The end of this account's suspension, or null when it isn't suspended. Fails open: a database hiccup signs no one out. */
export async function banOf(id: string): Promise<string | null> {
  const c = seen.get(id); let until = c && Date.now() - c.at < 60_000 ? c.until : undefined;
  if (until === undefined) {
    try { until = (await d1One<{ until: string }>("SELECT until FROM user_bans WHERE user_id = ?", [id]))?.until || null; } catch { return null; }
    if (seen.size > 5000) seen.clear(); seen.set(id, { at: Date.now(), until });
  }
  return until && until > new Date().toISOString() ? until : null;
}
export async function ban(id: string, until: string, reason: string, by: string) {
  await d1Run(BANS);
  await d1Run("INSERT INTO user_bans (user_id, until, reason, by_id) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET until = excluded.until, reason = excluded.reason, by_id = excluded.by_id, at = excluded.at", [id, until, reason, by]);
  seen.delete(id);
}
export async function unban(id: string) { await d1Run(BANS); await d1Run("DELETE FROM user_bans WHERE user_id = ?", [id]); seen.delete(id); }

/** What the student is told. */
export const bannedMessage = (until: string) => until >= FOREVER
  ? "This account has been suspended. If you think this is a mistake, write to support@rewindpyq.com."
  : `This account is suspended until ${new Date(until).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}. If you think this is a mistake, write to support@rewindpyq.com.`;
export class Banned extends Error { constructor(public until: string) { super(bannedMessage(until)); } }
