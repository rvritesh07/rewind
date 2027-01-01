import "server-only";
import { d1Batch, d1One } from "@/lib/d1";
import { sendEmail } from "@/lib/mail";
import { accountDeleted } from "@/lib/emailTemplates";
import { REVI_HISTORY_TABLE } from "@/lib/reviHistory";
import { COMMENTS_TABLE } from "@/lib/comments";
import { FEEDBACK_TABLE } from "@/lib/feedbackTable";
import { RECENT_TABLE } from "@/lib/recentMerge";
import { BANS } from "@/lib/bans";
import { PASSES_TABLE } from "@/lib/passes";

/** Deletes a student's account and everything kept for them, in one all-or-nothing batch: sign-in codes, saved papers,
 *  notifications and their phone subscriptions, Revi history, which papers they opened or downloaded, feedback, comments, their
 *  address in the unsubscribe list and in the sign-in rate counters. Papers and requests they shared stay on Rewind without their name. Plus payments
 *  (plus, plus_pay) are kept: they are financial records (refunds, tax). Used by Account → Delete and Admin → Students. */
export async function deleteAccount(id: string) {
  const u = await d1One<{ email: string; full_name: string | null; email_confirmed_at: string | null }>("SELECT email, full_name, email_confirmed_at FROM users WHERE id = ?", [id]);
  const email = (u?.email || "").toLowerCase();
  await d1Batch([
    { sql: REVI_HISTORY_TABLE }, // so the delete below never fails on a database that has no Revi history yet
    { sql: FEEDBACK_TABLE },
    { sql: COMMENTS_TABLE },
    { sql: RECENT_TABLE },
    { sql: BANS },
    { sql: PASSES_TABLE },
    { sql: "CREATE TABLE IF NOT EXISTS mail_optout (email TEXT PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP)" },
    ...["upload_notices", "push_subs", "announcement_log", "saved_papers", "auth_links", "revi_history", "feedback", "user_bans", "user_recent", "post_comments"].map((t) => ({ sql: `DELETE FROM ${t} WHERE user_id = ?`, params: [id] })),
    { sql: "DELETE FROM passes WHERE who = ?", params: [`u:${id}`] },
    { sql: "UPDATE paper_requests SET user_id = NULL WHERE user_id = ?", params: [id] },
    { sql: "UPDATE papers SET uploaded_by = NULL WHERE uploaded_by = ?", params: [id] },
    { sql: "UPDATE crawl_items SET uploaded_by = NULL WHERE uploaded_by = ?", params: [id] },
    ...(email ? [
      { sql: "DELETE FROM mail_optout WHERE email = ?", params: [email] },
      { sql: "DELETE FROM auth_rate WHERE k LIKE ?", params: [`%:${email}`] },
    ] : []),
    { sql: "DELETE FROM users WHERE id = ?", params: [id] },
  ]);
  if (u?.email_confirmed_at) await sendEmail(email, accountDeleted({ name: u.full_name })).catch((e) => console.error("mail", (e as Error).message)); // gone either way
}
