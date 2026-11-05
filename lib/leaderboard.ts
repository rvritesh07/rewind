// Leaderboard of students who shared papers. Real data only: approved student uploads (papers.origin = 'upload').
import { supabase } from "./supabase";

export type Period = "week" | "month" | "all";
export const PERIODS: Period[] = ["week", "month", "all"];
export type LbRow = { rank: number; name: string; papers: number; helped: number; first_at: string; is_me: boolean };
export type LbSummary = { students: number; papers: number; week_papers: number };
export type MyStats = { papers_all: number; papers_week: number; papers_month: number; rank_all: number | null; rank_week: number | null; rank_month: number | null; helped: number; pending: number };

// Milestones for approved papers (all time).
export const BADGES = [
  { at: 1, en: "First paper", hi: "पहला पेपर", icon: "🌱" },
  { at: 5, en: "Helper", hi: "हेल्पर", icon: "🤝" },
  { at: 15, en: "Senior", hi: "सीनियर", icon: "🎓" },
  { at: 30, en: "Legend", hi: "लेजेंड", icon: "🏆" },
] as const;
export const badgeFor = (n: number) => [...BADGES].reverse().find((b) => n >= b.at) || null;
export const nextBadge = (n: number) => BADGES.find((b) => n < b.at) || null;

export const asPeriod = (p?: string): Period => (p === "week" || p === "month" || p === "all" ? p : "week");

export async function getLeaderboard(period: Period, limit = 50): Promise<LbRow[]> {
  const sb = supabase(); if (!sb) return [];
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
