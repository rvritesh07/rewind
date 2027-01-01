// Which questions really came back in another year. Runs in the "Question index" job only (scripts/question-index.ts);
// the site just shows the finished list. Questions are compared by their words, not by a meaning model: the model we
// have knows English only, so every Hindi question looked like every other one, and "same topic" passed for "same question".
import type { PaperContent, Question } from "./rebuild/types";
import { isInstruction, type Again } from "./questions";

export type Unit = { paper: number; anchor: string; n: string; text: string; mcq: boolean };
/** How many questions of all papers each word is in, and how many questions there are: tells rare words from common ones, and real words from scan errors. */
export type Vocab = { n: number; df: Map<string, number> };

// "Answer the following", "Choose the correct option", "Write short notes on any two": the questions are in its parts
const LEAD = /\b(answer|attempt|choose|select|tick|fill\s+in|short\s+notes?|state\s+(whether|true)|true\s+(or|\/)\s+false|write\s+notes?|do\s+as\s+directed|multiple\s+choice|very\s+short|any\s+(one|two|three|four|five|six|seven|eight|ten)|each\s+of\s+the\s+following|define\s+the\s+following|explain\s+the\s+following|differentiate|distinguish)\b|उत्तर\s*(दीजिए|दें|लिख)|सही\s+(विकल्प|उत्तर)|रिक्त\s+स्थान|टिप्पणी|किन्हीं|निम्नलिखित\s+(में\s+से\s+किन्हीं|प्रश्नों|वाक्यों)/i;
const flat = (s: string) => s.replace(/\(?\s*(answer\s+in|in)\s+(about\s+|maximum\s+|not\s+more\s+than\s+)?\d+(\s*(-|–|to)\s*\d+)?\s+words\s*(each)?\s*\)?|\(\s*उत्तर[^()]{0,40}शब्दों\s+में[^()]{0,12}\)/gi, " ").replace(/\s+/g, " ").trim();
// the marks at the end ("2 + 3 = 5", "[5]", "(2)") and the options when the reader left them in the question
// the next section's heading run into the last question before it ("…their properties.Section–B (Short Answer Type Questions) 4×8=32")
const NEXT = /(?<=[.?।]\s*)\(?\s*(section|part|group|खण्ड|खंड)\s*[-–—]?\s*[‘'"]?[a-hक-घ]\b.*$/i;
const tidy = (s: string) => flat(s).replace(NEXT, "").replace(/\s*[([]\s*(a|A|1|i|क)\s*[)\]]\s.*[([]\s*(b|B|2|ii|ख)\s*[)\]]\s.*$/, "")
  .replace(/^\s*(q\.?\s*)?\d{1,3}\s*[.)]\s+/i, "").replace(/[\s([]*\d{1,2}(\s*[+×x=]\s*\d{1,2})*\s*(marks?|अंक)?[\s)\]]*$/i, (m, _a, _b, at: number, all: string) => (/[a-zऀ-ॿ:?।.]\s*$/i.test(all.slice(0, at)) && /[+×=[(]|marks?|अंक|^\s+\d$/.test(m) ? "" : m)).trim();

/** The questions of a paper one by one: parts of an "answer the following" stand alone, and the "OR" question counts too. */
export function units(c: PaperContent, paper: number): Unit[] {
  const out: Unit[] = [];
  c.sections.forEach((s, si) => s.questions.forEach((q, qi) => {
    const anchor = c.untyped ? "" : `${si}-${qi}`;
    const add = (x: Pick<Question, "text" | "parts" | "options">) => {
      const stem = tidy(x.text || ""), parts = (x.parts || []).filter((p) => p.text);
      if (parts.length >= 2 && (LEAD.test(stem) || parts.length >= 4 || stem.length < 15)) {
        const topic = /note|टिप्पणी|define|explain|differentiate|distinguish/i.test(stem) && stem.length < 90;
        for (const p of parts) { const t = tidy(p.text); out.push({ paper, anchor, n: `${q.n} (${p.n})`, text: topic && t.split(" ").length < 7 ? `${stem.replace(/[:\s-]+$/, "")}: ${t}` : t, mcq: (p.options?.length || 0) >= 3 }); }
      } else if (stem) out.push({ paper, anchor, n: q.n, text: [stem, ...parts.map((p) => `(${p.n}) ${tidy(p.text)}`)].join(" ").slice(0, 700), mcq: (x.options?.length || 0) >= 3 });
    };
    add(q); if (q.alt) add(q.alt);
  }));
  return out;
}

const DEV = /[ऀ-ॿ]/;
/** One spelling per word: Hindi has several for the same word (हिन्दी/हिंदी, चाँद/चांद, क़लम/कलम). */
const norm = (s: string) => s.normalize("NFD").replace(/[़‌‍]/g, "").normalize("NFC").toLowerCase().replace(/ँ/g, "ं").replace(/[ङञणनम]्(?=[क-ह])/g, "ं");
export const words = (s: string) => norm(s).match(/[\p{L}\p{M}]{2,}/gu) || [];
const ORDER: [RegExp, string][] = [[/\bfirst\b|प्रथम|पहल[ेाी]/gi, "1"], [/\bsecond\b|द्वितीय|दूसर[ेाी]/gi, "2"], [/\bthird\b|तृतीय|तीसर[ेाी]/gi, "3"], [/\bfourth\b|चतुर्थ|चौथ[ेाी]/gi, "4"]]; // the first Governor isn't the third
const numbers = (s: string) => (ORDER.reduce((t, [r, d]) => t.replace(r, ` ${d} `), s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))).match(/\d+(\.\d+)?/g) || []);
export function vocab(texts: Iterable<string>): Vocab {
  const v: Vocab = { n: 0, df: new Map() };
  for (const t of texts) { v.n++; for (const w of new Set(words(t))) v.df.set(w, (v.df.get(w) || 0) + 1); }
  return v;
}

// the box on an answer sheet, the cover of a booklet, a site's footer
const FORM = /roll\s*(code|no)|reg(istration)?\.?\s*no|signature|full\s+marks|pass\s+marks|serial\s+no|total\s+(no|number)\s+of\s+(pages|questions)|equal\s+marks|penalty|commission\s+may|हस्ताक्षर|पंजीयन|पंजीकरण|रौल|रोल\s*(कोड|न)|प्राप्तांक|पूर्णांक|मुद्रित\s+पृष्ठ|overwrite|erase|allotted|blacken|darken|P\s+a\s+g\s+e|गोलों|अनुदेश|विवेकानुसार|तथ्यात्मक|मुद्रण|प्रश्नों\s+(में\s+से\s+किन्हीं|के\s+उत्तर)|instructions|www\.|https?:|\.com\b/i;
const ASKS = /\?|:\s*$|\.{4,}|_{3,}|…|\b(what|which|who|whom|whose|when|where|why|how|define|explain|describe|discuss|state|write|find|prove|show|solve|draw|name|list|give|calculate|evaluate|compare|differentiate|distinguish|derive|obtain|determine|compute|mention|identify|illustrate|examine|analy[sz]e|elaborate|enumerate|justify|verify|construct|design|outline|comment|critically|short\s+notes?|convert|express|simplify|sketch|suggest|classify|examine|translate|summari[sz]e|assertion|integrate|differentiate|balance|label|do\s+you)\b|क्या|कौन|किस|कहाँ|कब|क्यों|कैसे|कितन|लिखिए|लिखें|कीजिए|करें|दीजिए|बताइए|बताएँ|बताओ|समझाइए|लिखो|करो|कथन|ज्ञात|खींचिए|सिद्ध|दर्शाइए|આપો|સમજાવો|ચર્ચો|ચર્ચા\s*કરો|જણાવો|વર્ણવો|લખો|દર્શાવો|તપાસો|વર્ણન\s*કરો|એટલે\s*શું/i;

// what goes before a set of questions, or a "read the passage" with nothing of its own to ask
const SHELL = /\bquestions?\s*(numbers?|nos?\.?)\s*\d+|\b(any\s+sort\s+of\s+mistake|codes?\s+given\s+below|select(ing)?\s+the\s+(correct|appropriate)\s+(answer|option))|उत्तर\s*पत्र|प्रश्न\s*(संख्या|सं\.?|क्रमांक)\s*\d+|प्रश्न-?\s*पुस्तिका|अनुक्रमांक|^(consider|read|study|observe|match|look\s+at|based\s+on)\s+(the\s+)?(following|given|above|column|list|passage)(\s+\S+){0,9}$|^(निम्नलिखित|दिए\s+गए|नीचे)(\s+\S+){0,4}\s+(पर\s+विचार|को\s+(पढ़|पढ))|outline\s+map|रेखा-?\s*मानचित्र|\b(in|from)\s+(the|this)\s+(above\s+|given\s+)?(passage|extract|poem|lines)|गद्यांश|काव्यांश|\b(following|given\s+below)\b[^?]{0,50}:\s*$|^[^?]*\b(any\s+\w+|terms?)?\s*(of\s+)?the\s+following\s*(terms?|questions?)?[\s.:]*$|(निम्नलिखित|नीचे)[^?]{0,70}:\s*$|^(two\s+statements|read\s+the\s+(following|given))|^given\s+below\s+are\s+two\s+statements[^:]*[.:]?$|above\s+passage|\b(these\s+lines|this\s+extract|form\s+of\s+the\s+words)\b|इस\s+पृष्ठ|कॉलम|प्रत्येक\s+का|^(write|explain|define|describe|discuss|give|state)\b.*\b(in|of|the|and|for|by|with|any)$|\bcolumns?\s*[-–]?\s*(I|A)\b/i;
/** The question in one language, when it reads like a question a person can follow; "" when the scan spoilt it. */
export function readable(text: string, v: Vocab): string {
  const t = text.trim(); if (t.length < 12 || FORM.test(t) || SHELL.test(t) || isInstruction(t) || !ASKS.test(t)) return "";
  // half a question ("saplings along the boundary…"), or sums that lost their signs ("Prove that ADE ABC", "\\frac")
  if (/^[a-z]/.test(t) || /\\[a-z]|[\^_{}]|\$|\b[A-Z]{2,4}\s+[A-Z]{3,4}\b(?!\s+[a-z]+ly)|=\s*(है|तो|then\b|[,.;:?]|$)/.test(t)) return ""; // the last: "sin θ = है", its value lost
  if (/irrational|अपरिमेय/i.test(t) && /\d/.test(t) && !t.includes("√")) return ""; // "Prove that 5 is irrational": the root sign was lost
  if ((t.match(/[\p{L}\p{M}]/gu) || []).length < t.replace(/\s/g, "").length * 0.6) return "";
  const main = DEV.test(t) ? /[^\p{Script=Devanagari}\p{Script=Latin}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]/u : /[^\p{Script=Latin}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]/u;
  const other = !DEV.test(t) && !/[a-z]{3}/i.test(t); // a paper in Urdu, Bengali, Tamil…: its own letters are fine
  if (!other && main.test(t)) return "";
  const ws = words(t); if (ws.length < (/\?\s*$/.test(t) && !ASKS.test(t.replace(/\?/g, "")) ? 4 : 2)) return "";
  const known = ws.filter((w) => (v.df.get(w) || 0) >= 4).length / ws.length;
  const loose = t.split(/\s+/).filter((x) => /^[^\p{L}\p{N}\p{M}]*[\p{L}\p{N}][^\p{L}\p{N}\p{M}]*$/u.test(x) && !/^[aAIixyzabcnPQRSTVABC0-9(),.:?]+$/.test(x)).length; // stray letters: "o W o"
  return known >= 0.85 && loose <= 1 + ws.length * 0.1 ? t : "";
}
/** Options the reader ran into the question ("…not a member of SAARC ? India Nepal China") are cut after its question mark. */
const ends = (s: string) => { const i = s.lastIndexOf("?"); return (i > 10 && i < s.length - 1 && !ASKS.test(s.slice(i + 1)) ? s.slice(0, i + 1) : s).replace(/([.?।:"”)])[\s\\([]*\d{1,2}(\s*[+×x=]\s*\d{1,2})*[\s\\)\]]*$/, "$1"); };
/** A bilingual paper prints each question twice: its Hindi and its English, each on its own. */
export function split(text: string): string[] {
  if (!DEV.test(text)) return [ends(text)];
  const runs: { d: boolean; s: string }[] = [];
  for (const w of text.split(" ")) {
    const d = DEV.test(w) ? true : /[a-z]{3,}/i.test(w) ? false : null, last = runs[runs.length - 1];
    if (!last || (d !== null && d !== last.d)) runs.push({ d: d ?? false, s: w }); else last.s += ` ${w}`;
  }
  // English words inside a Hindi sentence ("DNA क्या है") stay in it: only a long English run is the translation
  const en = runs.filter((r) => !r.d && words(r.s).length >= 4).map((r) => r.s).join(" ");
  const hi = runs.filter((r) => r.d || words(r.s).length < 4).map((r) => r.s).join(" ");
  return [hi, en].map(ends).map((x) => x.replace(/^[\s/|).:-]+|[\s/|(]+$/g, "").trim()).filter((x) => words(x).length >= 2);
}

// words of the frame, not of the question: "Which of the following is not correctly matched?" says nothing by itself
const FRAME = new Set(["not", "following", "correct", "correctly", "incorrect", "incorrectly", "matched", "match", "pair", "pairs", "statement", "statements", "option", "options", "answer", "select", "choose", "arrange", "order", "chronological", "chronologically", "true", "false", "consider", "given", "below", "above", "column", "list", "blank", "blanks", "fill", "suitable", "word", "words", "read", "passage", "carefully", "question", "questions", "prove", "find", "value", "solve", "evaluate", "simplify", "explain", "write", "short", "note", "notes", "sentence", "sentences", "figure", "diagram", "marks", "either", "any", "one", "two", "three", "four", "five", "assertion", "reason", "reasons", "give", "define", "terms", "term", "differentiate", "distinguish", "between", "describe", "discuss", "highlight", "mention", "analyse", "analyze", "examine", "justify", "support", "elaborate", "state", "comment", "evaluate", "enumerate", "outline", "what", "which", "briefly", "detail", "suitable", "example", "examples", "main", "data", "items", "expression", "expressions",
  ..."निम्नलिखित निम्न मिलान सुमेलित युग्म युग्मों कथन कथनों कथन विकल्प विकल्पों सही गलत सत्य असत्य चयन चुनिए चुनें कीजिए करें लिखिए लिखें दीजिए सिद्ध ज्ञात मान हल कालक्रमानुसार कालक्रम व्यवस्थित क्रम विचार पढ़िए पढ़कर गद्यांश ध्यानपूर्वक प्रश्न प्रश्नों उत्तर रिक्त स्थान स्थानों पूर्ति भरिए वाक्य वाक्यों शब्द शब्दों टिप्पणी संक्षिप्त व्याख्या वर्णन चित्र अभिकथन कारण सूची निकालिए बताइए किन्हीं किसी दो तीन चार पाँच टिप्पणियाँ अंतर अन्तर शुद्ध अशुद्ध आँकड़ों पदों स्पष्ट चर्चा विवेचना उल्लेख उजागर विश्लेषण उदाहरण सहित प्रमुख मुख्य समझाइए स्तंभ".split(" ").map((w) => norm(w))]);
// a word that turns the question round: both must have it, or neither
const TURNS = [/\b(not|never|incorrect|false|except)\b|नहीं|असत्य|गलत/i, /\b(minimum|least|lowest|smallest|decreases?|disadvantages?|demerits?)\b|न्यूनतम|सबसे\s+(कम|छोटा)|हानि/i, /\b(maximum|most|highest|largest|increases?|advantages?|merits?)\b|अधिकतम|सबसे\s+(अधिक|बड़ा)|लाभ/i];
const turn = (s: string) => TURNS.map((r) => (r.test(s) ? 1 : 0)).join("");
type Side = { u: number; text: string; ok: boolean; w: string[]; run: string; nums: string[]; not: string; total: number };
const tri = (w: string) => { const p = ` ${w} `, s = new Set<string>(); for (let i = 0; i < p.length - 2; i++) s.add(p.slice(i, i + 3)); return s; };
const near = (a: string, b: string) => { const x = tri(a), y = tri(b); let c = 0; for (const t of x) if (y.has(t)) c++; return (2 * c) / (x.size + y.size); };

export function sameQuestion(a: Side, b: Side, v: Vocab, weight: (w: string) => number): boolean {
  if (a.not !== b.not) return false;
  if (a.nums.length || b.nums.length) { // other numbers make it another sum
    const rest = [...b.nums]; let c = 0; for (const x of a.nums) { const i = rest.indexOf(x); if (i >= 0) { rest.splice(i, 1); c++; } }
    if ((2 * c) / (a.nums.length + b.nums.length) < 0.85) return false;
  }
  const bs = new Set(b.w), as = new Set(a.w); let sum = 0;
  // a word the scan spelt wrong (unknown elsewhere) may stand for a near one; "advantages" and "disadvantages", both real words, may not
  const best = (w: string, set: Set<string>, list: string[]) => { if (set.has(w)) return 1; const odd = (v.df.get(w) || 0) < 4; let m = 0; for (const x of list) if (w.length > 4 && x.slice(0, 5) === w.slice(0, 5) && Math.abs(x.length - w.length) <= 3) return 1; else if (odd || (v.df.get(x) || 0) < 4) { const d = near(w, x); if (d > m) m = d; } return m >= 0.6 ? m : 0; };
  const top = Math.max(...a.w.map(weight), ...b.w.map(weight)); let oddA = false, oddB = false; // a telling word on each side that the other lacks
  for (const w of a.w) { const m = best(w, bs, b.w); sum += weight(w) * m; if (!m && weight(w) > top * 0.6 && !b.run.includes(w)) oddA = true; }
  for (const w of b.w) { const m = best(w, as, a.w); sum += weight(w) * m; if (!m && weight(w) > top * 0.6 && !a.run.includes(w)) oddB = true; }
  return !(oddA && oddB) && sum / (a.total + b.total) >= 0.75;
}

/** The questions asked in two or more years. years[i] is the year of paper i. Most years first, then the newest. */
export function comeBack(us: Unit[], years: number[], v: Vocab): Again[] {
  const weight = (w: string) => (FRAME.has(w) ? 0.3 : 1) * Math.log(1 + v.n / (1 + (v.df.get(w) || 0)));
  const rare = (w: string) => !FRAME.has(w) && (v.df.get(w) || 0) < Math.max(3, v.n * 0.012);
  const sides: Side[] = [];
  us.forEach((x, u) => { for (const text of split(x.text)) {
    const w = [...new Set(words(text))]; if (w.length < 2 || !w.some(rare)) continue;
    sides.push({ u, text, ok: !!readable(x.mcq ? `${text} :` : text, v), w, run: words(text).join(""), nums: numbers(text), not: turn(text), total: w.reduce((s, y) => s + weight(y), 0) });
  } });
  // only questions sharing one of their rarer words are compared
  const by = new Map<string, number[]>();
  const keys = (s: Side) => [...s.w].sort((a, b) => weight(b) - weight(a)).slice(0, 8);
  sides.forEach((s, i) => { for (const k of keys(s)) { const l = by.get(k); if (l) l.push(i); else by.set(k, [i]); } });
  const links = new Map<number, Set<number>>();
  sides.forEach((s, i) => { if (!s.ok) return; // a question we can show, against every copy of it, spoilt or not
    const seen = new Set<number>();
    for (const k of keys(s)) for (const j of by.get(k)!) {
      if (j === i || seen.has(j) || sides[j].u === s.u) continue; seen.add(j);
      if (sameQuestion(s, sides[j], v, weight)) (links.get(i) ?? links.set(i, new Set()).get(i)!).add(j);
    } });
  // one file under two years (a wrong date, a re-upload): nearly every question "comes back", so those two count as one year
  const count = new Map<number, number>(), shared = new Map<string, Set<number>>(); for (const x of us) count.set(x.paper, (count.get(x.paper) || 0) + 1);
  for (const [i, l] of links) for (const j of l) { const a = us[sides[i].u].paper, b = us[sides[j].u].paper; if (a !== b) (shared.get(`${a}|${b}`) ?? shared.set(`${a}|${b}`, new Set()).get(`${a}|${b}`)!).add(sides[i].u); }
  const year = [...years];
  for (const [k, set] of shared) { const [a, b] = k.split("|").map(Number); if (set.size >= 8 && set.size >= 0.7 * Math.min(count.get(a)!, count.get(b)!)) { const y = Math.min(year[a], year[b]); year[a] = y; year[b] = y; } }

  const used = new Set<number>(), out: Again[] = [];
  const groups = [...links].map(([i, l]) => ({ i, l: [...l] })).sort((a, b) => new Set(b.l.map((j) => year[us[sides[j].u].paper])).size - new Set(a.l.map((j) => year[us[sides[j].u].paper])).size || year[us[sides[b.i].u].paper] - year[us[sides[a.i].u].paper]);
  for (const { i, l } of groups) {
    const members = [...new Set([sides[i].u, ...l.map((j) => sides[j].u)])].filter((u) => !used.has(u));
    if (!members.includes(sides[i].u) || new Set(members.map((u) => year[us[u].paper])).size < 2) continue;
    members.forEach((u) => used.add(u));
    // the words shown: the clearest copy of each language, the one with the fewest words nobody else has written
    const odd = (s: Side) => s.w.filter((w) => (v.df.get(w) || 0) < 4).length;
    const pick = (d: boolean) => sides.filter((s) => s.ok && DEV.test(s.text) === d && members.includes(s.u)).sort((a, b) => odd(a) - odd(b) || a.text.length - b.text.length)[0]?.text;
    const at = new Map<number, Again["at"][number]>(); for (const u of members) if (!at.has(us[u].paper)) at.set(us[u].paper, [us[u].paper, us[u].anchor, us[u].n]);
    out.push({ t: pick(false) || pick(true)!, h: pick(true), at: [...at.values()] });
  }
  return out;
}
