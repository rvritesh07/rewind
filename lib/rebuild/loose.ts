// A second try at a read paper whose questions the rules reader (parse.ts) couldn't tell apart: many universities print
// "Q.1(a) …", "Que.1 … OR(14)Que.1 …", "प्रश्न-१", or the PDF's own text runs them together ("…since 1947.2. Discuss").
// Cuts at every question mark it knows, as long as the numbers count up. Only for finding questions that came back
// (scripts/question-index.ts), which checks each one before it is shown; never for a typed-out paper page.
import type { Line } from "./extract";
import type { PaperContent, Question } from "./types";

const DIG = "0-9०-९૦-૯";
const num = (s: string) => s === "ર" ? 2 : Number(s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).replace(/[૦-૯]/g, (d) => String(d.charCodeAt(0) - 0xae6)));
const NAMED = new RegExp(String.raw`(?:(?<![a-z])Q(?:ue(?:s(?:tion)?)?)?\s*[.\-–:]*\s*(?:No\.?\s*)?|(?:प्रश्न|પ્રશ્ન|પ્રશ્ર|પ્ર્ન|પ્રન્ન)\s*(?:सं\.?|क्र\.?)?\s*[.\-–:]*\s*)([${DIG}]{1,2}|ર(?=\s))(?![${DIG}%])\s*[.):\-–।]*\s*`, "g");
const PLAIN = new RegExp(String.raw`(?:^|(?<=[\n.?!:;)\]।|])\s*|(?<=\p{L})(?=\d{1,2}\.\s)|(?<=\s)(?=\d{2,4}\.))([${DIG}]{1,4})\s*(?:[.)]|(?=[a-h][.)]))\s*(?=["“‘'(]?\p{L})`, "gmu");
const PART = /(?:^|(?<=[\s.?!:;)\]।,]))\(?\s*([a-hA-H]|i{1,3}|iv|vi{0,3}|ix|x|[1-9]|[क-ङ]|अ|ब|स|द)\s*(?:\)|(?<=[1-9a-h])\.(?=\s*["“‘(]?[A-Z]|\s+[ऀ-૿]))\s*(?=\S)/g;
const OR = /(?:^|(?<=[\s.?!)\]।]))(?:OR\b|अथवा|અથવા)\s*(?:\(\s*[0-9०-९૦-૯]{1,2}\s*\))?\s*/g;
// the same question again in an old Hindi font's codes ("…poverty in India.xjhch dh vo/kkj.kk dks"): cut
const CODES = /(?<=[.?:)])\s*(?=[^.?]*(?<![A-Za-z])(?:ds|dk|dh|esa|dks|rFkk|gS|gSa|ij|dhft|fyf[k\[])(?![A-Za-z]))[\s\S]*$/;
const trim = (s: string) => s.replace(CODES, "").replace(/-{4,}|={4,}|_{8,}/g, " ").replace(/(?:UNIT|SECTION|Unit|Section)\s*[-–—&]?\s*(?:[IVX]+|[A-D])\s*$/, "").replace(/\b(CO|BL)\b\s*(?=\b(CO|BL|\d)\b)/g, "").replace(/\s+/g, " ").replace(/\[\s*\d{1,2}\s*\](\s*\d\b){0,3}/g, " ").replace(/\s*\bCO\s*-?\d.{0,20}$|(\s*\(\s*\d{1,2}\s*\))+\s*$/, "").trim();

type Mark = { n: number; at: number; end: number };
/** The marks whose numbers count up; a number that jumps ("in 1947." → 47) isn't a question. Starting again at 1 is a new section. */
function inOrder(all: Mark[]): Mark[] {
  const out: Mark[] = []; let last = 0;
  // marks glued to the next number ("…countries like India. 202. Discuss": 20 marks, then question 2)
  for (const x of all) {
    const n = x.n > 20 && x.n !== last + 1 && String(x.n).endsWith(String(last + 1)) ? last + 1 : x.n;
    if (n === last + 1 || n === 1 || (last && (n === last || n === last + 2))) { out.push({ ...x, n }); last = n; }
  }
  return out;
}
export function looseQuestions(lines: Line[]): PaperContent["sections"] {
  const all = lines.map((l) => l.text).join("\n");
  const find = (r: RegExp) => inOrder([...all.matchAll(r)].map((m) => ({ n: num(m[1]), at: m.index!, end: m.index! + m[0].length })));
  const named = find(NAMED), marks = named.length >= 2 ? named : find(PLAIN);
  const sec: Question[] = [];
  marks.forEach((m, i) => {
    for (const body of all.slice(m.end, marks[i + 1]?.at ?? all.length).split(OR)) {
      const cuts = [...body.matchAll(PART)].filter((c, _j, l) => !/[2-9]/.test(c[1]) || l.some((x) => x[1] === "1")), stem = trim(body.slice(0, cuts[0]?.index ?? body.length)).slice(0, 600);
      const parts = cuts.map((c, j) => ({ n: c[1].toLowerCase(), text: trim(body.slice(c.index! + c[0].length, cuts[j + 1]?.index ?? body.length)).slice(0, 600) })).filter((p) => p.text);
      // (a)…(d) of a few words each under a question of its own are its options
      const mcq = stem.length >= 15 && parts.length >= 3 && parts.reduce((a, p) => a + p.text.length, 0) / parts.length < 22 && !/note|टिप्पणी|નોંધ|following|निम्न/i.test(stem);
      // "Q.1(a) …", "Q.1(b) …": nothing said for all of them, so each is a question
      if (!stem) sec.push(...parts.map((p) => ({ n: `${m.n} (${p.n})`, text: p.text })));
      else sec.push({ n: String(m.n), text: stem, ...(mcq ? { options: parts.map((p) => p.text) } : parts.length ? { parts } : {}) });
    }
  });
  return sec.length ? [{ questions: sec }] : [];
}
