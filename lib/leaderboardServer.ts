import "server-only";
import { unstable_cache } from "next/cache";
import { leaderboard, leaderboardSummary } from "./people";
import type { LbRow, LbSummary, Period } from "./leaderboard";

// kept for 30 minutes (a new upload shows up within that): the home and upload pages show it on every visit, and each read counts every uploaded paper
const board = unstable_cache((period: string, limit: number) => leaderboard(period, limit), ["lb-board"], { revalidate: 1800, tags: ["leaderboard"] });
const summary = unstable_cache(() => leaderboardSummary(), ["lb-summary"], { revalidate: 1800, tags: ["leaderboard"] });
export async function getLeaderboard(period: Period, limit = 50): Promise<LbRow[]> {
  return board(period, limit).then((r) => r as unknown as LbRow[]).catch((e) => { console.error("leaderboard", (e as Error).message); return []; });
}
export async function getLbSummary(): Promise<LbSummary> {
  const empty = { students: 0, papers: 0, week_papers: 0 };
  return summary().catch((e) => { console.error("leaderboard_summary", (e as Error).message); return empty; });
}
