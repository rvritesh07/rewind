// Leaderboard of students who shared papers. Real data only: approved student uploads (papers.origin = 'upload').

export type Period = "week" | "month" | "all";
export const PERIODS: Period[] = ["week", "month", "all"];
export type LbRow = { rank: number; name: string; initials?: string; avatar?: string | null; papers: number; helped: number; first_at: string; is_me: boolean; plus?: boolean };
export type LbSummary = { students: number; papers: number; week_papers: number };
export type MyStats = { papers_all: number; papers_week: number; papers_month: number; rank_all: number | null; rank_week: number | null; rank_month: number | null; helped: number; pending: number };

// Milestones for approved papers (all time).
export const BADGES = [
  { at: 1, en: "First paper", hi: "पहला पेपर", icon: "sprout" },
  { at: 5, en: "Helper", hi: "हेल्पर", icon: "hands" },
  { at: 15, en: "Senior", hi: "सीनियर", icon: "cap" },
  { at: 30, en: "Legend", hi: "लेजेंड", icon: "trophy" },
] as const;
export const badgeFor = (n: number) => [...BADGES].reverse().find((b) => n >= b.at) || null;
export const nextBadge = (n: number) => BADGES.find((b) => n < b.at) || null;

export const asPeriod = (p?: string): Period => (p === "week" || p === "month" || p === "all" ? p : "week");

