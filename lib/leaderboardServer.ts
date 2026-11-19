import "server-only";
import { db as supabase } from "./db";
import type { LbRow, LbSummary, Period } from "./leaderboard";

export async function getLeaderboard(period: Period, limit = 50): Promise<LbRow[]> {
  const sb = supabase(); if (!sb) return [];
  // v2 adds initials and the Google profile picture; the old function stays as a fallback
  const v2 = await sb.rpc("leaderboard_v2", { p_period: period, p_limit: limit });
  if (!v2.error) return (v2.data || []) as LbRow[];
  const { data, error } = await sb.rpc("leaderboard", { p_period: period, p_limit: limit });
  if (error) { console.error("leaderboard", error.message); return []; }
  return (data || []) as LbRow[];
}
export async function getLbSummary(): Promise<LbSummary> {
  const sb = supabase(); const empty = { students: 0, papers: 0, week_papers: 0 }; if (!sb) return empty;
  const { data, error } = await sb.rpc("leaderboard_summary");
  if (error) { console.error("leaderboard_summary", error.message); return empty; }
  return ((data || [])[0] as LbSummary) || empty;
}
