import "server-only";
import { unstable_cache } from "next/cache";
import { d1All, d1Batch } from "@/lib/d1";
import { FEEDBACK_LATER, FEEDBACK_TABLE } from "@/lib/feedbackTable";

/** Runs fn; if the table or its newer columns aren't there yet, makes them and runs it again. */
export async function withFeedback<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); }
  catch (e) {
    if (!/no such (table|column)/i.test(String((e as Error)?.message))) throw e;
    await d1Batch([{ sql: FEEDBACK_TABLE }]);
    for (const sql of FEEDBACK_LATER) await d1Batch([{ sql }]).catch(() => {}); // each alone: one that already exists just fails
    return fn();
  }
}
export const feedbackCounts = () => withFeedback(() => d1All<{ kind: string; score: number; n: number; said: number }>("SELECT kind, score, COUNT(*) n, SUM(reason IS NOT NULL OR note IS NOT NULL) said FROM feedback WHERE kind IN ('paper', 'star') GROUP BY kind, score"));

export type Proof = { right: number; papers: number; stars: number; ratings: number; words: { id: number; score: number; note: string; name: string }[] };
/** The home page's numbers and the words the owner chose, kept for 6 hours (a change in the admin shows at once). The
 *  average is of every rating, never only the good ones. */
export const getProof = unstable_cache(async (): Promise<Proof> => {
  const [c, words] = await Promise.all([feedbackCounts(), withFeedback(() => d1All<{ id: number; score: number; note: string; name: string | null }>(
    "SELECT f.id, f.score, f.note, u.full_name name FROM feedback f LEFT JOIN users u ON u.id = f.user_id WHERE f.kind = 'star' AND f.pub = 2 ORDER BY f.at DESC LIMIT 6"))]);
  const sum = (kind: string, f: (r: { score: number; n: number }) => number) => c.reduce((a, r) => a + (r.kind === kind ? f(r) : 0), 0);
  const papers = sum("paper", (r) => r.n), ratings = sum("star", (r) => r.n);
  return { papers, right: papers ? sum("paper", (r) => (r.score > 0 ? r.n : 0)) / papers : 0, ratings, stars: ratings ? sum("star", (r) => r.score * r.n) / ratings : 0,
    words: words.map((w) => ({ ...w, name: String(w.name || "").trim().split(/\s+/)[0] || "A student" })) };
}, ["proof-v1"], { revalidate: 21600, tags: ["feedback"] });
