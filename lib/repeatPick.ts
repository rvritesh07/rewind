import { realRepeats, type Shard } from "./questions";

// The paper page's "questions that come back" (components/RepeatQs), from the subject's question file. Three or more
// years typed out: the repeats, this paper's own first. Exactly two years, one after the other (2025 and 2026): the same,
// said to come from those two only. Otherwise there's too little to tell, and the page says so.
export type Picked = { kind: "list" | "pair"; years: number[]; items: { i: number; years: number[] }[] } | { kind: "few"; years: number[] };
export function pickRepeats(s: Shard | null, paper: string, max = 6): Picked {
  const years = s ? [...new Set(s.papers.map((p) => p[1]))].sort((a, b) => a - b) : [];
  const kind = years.length >= 3 ? "list" : years.length === 2 && years[1] - years[0] === 1 ? "pair" : null;
  const rep = s ? realRepeats(s) : [];
  if (!s || !kind || !rep.length) return { kind: "few", years };
  const yrs = (g: number[]) => [...new Set(g.map((i) => s.papers[s.q[i][0]][1]))].sort((a, b) => a - b);
  const mine = (g: number[]) => g.some((i) => s.papers[s.q[i][0]][0] === paper);
  // the question as it was asked most recently (this paper's wording when it's one of them)
  const shown = (g: number[]) => g.find((i) => s.papers[s.q[i][0]][0] === paper) ?? g.reduce((a, i) => (s.papers[s.q[i][0]][1] > s.papers[s.q[a][0]][1] ? i : a), g[0]);
  const items = [...rep].sort((a, b) => Number(mine(b)) - Number(mine(a)) || yrs(b).length - yrs(a).length).slice(0, max).map((g) => ({ i: shown(g), years: yrs(g) }));
  return { kind, years, items };
}
