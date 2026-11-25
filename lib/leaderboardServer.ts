import "server-only";
import { leaderboard, leaderboardSummary } from "./people";
import type { LbRow, LbSummary, Period } from "./leaderboard";

export async function getLeaderboard(period: Period, limit = 50): Promise<LbRow[]> {
  return leaderboard(period, limit).then((r) => r as unknown as LbRow[]).catch((e) => { console.error("leaderboard", (e as Error).message); return []; });
}
export async function getLbSummary(): Promise<LbSummary> {
  const empty = { students: 0, papers: 0, week_papers: 0 };
  return leaderboardSummary().catch((e) => { console.error("leaderboard_summary", (e as Error).message); return empty; });
}
