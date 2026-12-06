// Revi's message box on a paper: "Q12", "question 3b" or a few words from a question finds that question.
type Q = { n: string; text: string };
const num = (n: string) => n.replace(/^q(uestion)?\.?\s*/i, "").replace(/[.)]$/, "").toLowerCase();

export function findQ<T extends Q>(qs: T[], ask: string): T | undefined {
  const s = ask.trim().toLowerCase(); if (!s) return;
  const m = s.match(/^(?:q(?:uestion|\.|no\.?)?\s*)?(\d+\s*[a-z]?)\.?$/) || s.match(/\bq(?:uestion)?\.?\s*(\d+\s*[a-z]?)\b/);
  if (m) { const want = m[1].replace(/\s+/g, ""); return qs.find((q) => num(q.n) === want) || qs.find((q) => num(q.n) === want.replace(/[a-z]$/, "")); }
  // otherwise the question that shares the most words of three letters or more
  const words = s.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  let best: T | undefined, score = 0;
  for (const q of qs) { const t = q.text.toLowerCase(); const n = words.filter((w) => t.includes(w)).length; if (n > score) { best = q; score = n; } }
  return score ? best : undefined;
}
