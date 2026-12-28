import type { Again, Shard } from "./questions";

// The paper page's "questions that come back" (components/RepeatQs), from the finished list in the subject's question
// file (lib/repeats): this paper's own first, then the ones asked in the most years. Two years are enough, next to each
// other or not. One year, nothing found, or a file made before the list existed: the page says so instead.
export type Picked = { kind: "list" | "few"; years: number[]; items: { t: string; href: string; years: number[] }[] };
export function pickRepeats(s: Shard | null, paper: string | null, hi = false): Picked {
  const years = s?.again ? [...new Set(s.papers.map((p) => p[1]))].sort((a, b) => a - b) : [];
  if (!s?.again?.length) return { kind: "few", years, items: [] };
  const own = (g: Again) => g.at.find((a) => s.papers[a[0]][0] === paper);
  const newest = (g: Again) => g.at.reduce((a, b) => (s.papers[b[0]][1] > s.papers[a[0]][1] ? b : a));
  const items = s.again.map((g) => ({ g, mine: !!own(g), years: [...new Set(g.at.map((a) => s.papers[a[0]][1]))].sort((a, b) => a - b) }))
    .sort((a, b) => Number(b.mine) - Number(a.mine) || b.years.length - a.years.length)
    // a link that opens a paper with the question: this one jumps down its own page, any other opens at the question
    .map(({ g, years }) => { const a = own(g) || newest(g); return { t: (hi && g.h) || g.t, years, href: `/paper/${s.papers[a[0]][0]}${a[1] ? `#q${a[1]}` : ""}` }; });
  return { kind: "list", years, items };
}
