import "server-only";
import { unstable_cache } from "next/cache";
import { leaderboard, leaderboardSummary } from "./people";
import type { LbRow, LbSummary, Period } from "./leaderboard";

// The home, upload and leaderboard pages show these on every view, and each one adds up every paper (a full scan of
// papers: ~7k D1 rows, three scans per home page). They are the same for everyone, so they are kept 10 minutes. A
// failed read throws inside the cache, so an empty board is never kept.
const opts = { revalidate: 600, tags: ["leaderboard", "catalog"] };
const board = unstable_cache((period: Period, limit: number) => leaderboard(period, limit), ["lb-board"], opts);
const summary = unstable_cache(() => leaderboardSummary(), ["lb-summary"], opts);

export async function getLeaderboard(period: Period, limit = 50): Promise<LbRow[]> {
  return board(period, limit).then((r) => r as unknown as LbRow[]).catch((e) => { console.error("leaderboard", (e as Error).message); return []; });
}
export async function getLbSummary(): Promise<LbSummary> {
  const empty = { students: 0, papers: 0, week_papers: 0 };
  return summary().catch((e) => { console.error("leaderboard_summary", (e as Error).message); return empty; });
}
