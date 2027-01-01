// Is each "question that came back" really a question? Headings and rules of the paper ("Section B has 5 long answer
// questions…") are printed every year, so they come back more than any question does; word rules (lib/questions,
// lib/repeats) kept missing the next wording. Here a model reads each line once; its verdict is kept on R2, so the daily
// run only asks about new lines. A line with no verdict yet isn't shown.
import { createHash } from "node:crypto";

export type Line = { t: string; h?: string };
export type Verdicts = Record<string, 0 | 1 | 2>; // 0: not a question · 1: fine · 2: fine, but its Hindi isn't
const key = (x: Line) => createHash("sha1").update(`${x.t}|${x.h || ""}`).digest("hex").slice(0, 16);
const ASK = `You check a list for Indian students called "Questions that keep coming back". Every numbered line was cut by a program out of real exam papers. Most are questions; some are not.
A line is BAD when any of these is true:
- it is an instruction, a heading or a rule of the paper, not a question ("Section B has 5 long answer questions, answer any 4", "Use of electronic appliances is prohibited", "Draw neat diagrams wherever required", "Write short notes on any two")
- the thing it asks about is missing, so a student can't answer it ("State the meaning of:", "How will you bring about the following conversions?", "Who is the author of the book,", "Name the poem of the given lines", "In the given figure, prove that")
- it is broken off, scrambled, or lost the numbers or signs it needs
- two unrelated questions are mixed into one
A line is GOOD when a student can read it alone and know what to answer. An unfinished sentence is GOOD when it clearly wants its last word ("SDI stands for", "The cheapest source of finance is", "नियोजन होता है"). "Write short notes on the following: Osmosis" is GOOD, because it names its topic. "State and prove Ohm's law" is GOOD. A question with an OR choice is GOOD. Small spelling mistakes are fine. So are short questions about a story or poem that name its people, in any Indian language.
"EN || HI" is one question in English and Hindi. If only the Hindi is BAD or asks something else, write the number with h.
Reply with the BAD numbers only, separated by commas ("3, 7h, 12"), or "none".`;

/** The model's reply ("3, 7h, 12" or "none") as verdicts for n lines; null when it isn't a reply at all. */
export function verdicts(reply: string, n: number): (0 | 1 | 2)[] | null {
  const s = reply.trim(); if (!/^(none\.?|\d+\s*h?(\s*[,;\n]\s*\d+\s*h?)*[.,]?)$/i.test(s)) return null;
  const out = Array<0 | 1 | 2>(n).fill(1);
  for (const m of s.matchAll(/(\d+)\s*(h?)/gi)) { const i = Number(m[1]) - 1; if (i < 0 || i >= n) return null; out[i] = m[2] ? 2 : 0; }
  return out;
}

const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
const BATCH = 36, MAX = 150; // 150 batches is every line there is, three times over: ~1,700 of the 10,000 free AI units a day
/** Adds a verdict for every line that has none. Lines whose batch failed stay without one, for the next run. */
export async function judge(lines: Line[], known: Verdicts): Promise<void> {
  const fresh = [...new Map(lines.map((x) => [key(x), x])).entries()].filter(([k]) => known[k] === undefined);
  const batches = []; for (let i = 0; i < fresh.length; i += BATCH) batches.push(fresh.slice(i, i + BATCH));
  const ask = async (b: typeof fresh) => {
    const text = b.map(([, x], i) => `${i + 1}. ${(x.h && x.h !== x.t ? `${x.t.slice(0, 420)} || ${x.h.slice(0, 300)}` : x.t.slice(0, 500)).replace(/\s+/g, " ")}`).join("\n");
    for (let a = 0; a < 3; a++) try {
      const r = await fetch(`${API}/ai/read`, { method: "POST", signal: AbortSignal.timeout(60_000), headers: { "content-type": "application/json", "x-sync-key": (process.env.DATA_SYNC_KEY || "").trim() }, body: JSON.stringify({ prompt: ASK, text, max_tokens: 400 }) });
      const v = r.ok ? verdicts(String(((await r.json()) as { text?: string }).text || ""), b.length) : null;
      if (v) { b.forEach(([k], i) => { known[k] = v[i]; }); return; }
    } catch { /* again */ }
  };
  const queue = batches.slice(0, MAX);
  await Promise.all(Array.from({ length: 4 }, async () => { for (let b = queue.shift(); b; b = queue.shift()) await ask(b); }));
  console.log(`${fresh.length} new lines read, ${fresh.filter(([k]) => known[k] === 0).length} of them not questions, ${fresh.filter(([k]) => known[k] === undefined).length} left for the next run`);
}
/** The lines that are questions, without a Hindi that isn't; `waiting` counts those with no verdict yet (left out). */
export function onlyQuestions<T extends Line>(lines: T[], known: Verdicts): { again: T[]; waiting: number } {
  let waiting = 0;
  const again = lines.flatMap((x) => { const v = known[key(x)]; if (v === undefined) waiting++; return !v ? [] : v === 2 ? [{ ...x, h: undefined }] : [x]; });
  return { again, waiting };
}
