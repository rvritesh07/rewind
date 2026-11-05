// Works out where an uploaded paper belongs (board/university/exam → class/course → subject → year → session)
// from the paper's own header text. Pure function: the caller loads the catalogue and creates anything missing.
import type { Line } from "./extract";
import type { PaperContent } from "./types";

export type CatBody = { id: string; category_id: string; name: string; short_name: string | null; name_hi: string | null };
export type CatProgram = { id: string; body_id: string; name: string };
export type CatSubject = { id: string; program_id: string; name: string; code: string | null };

export type NewBody = { category_id: string; kind: string; name: string; short_name: string | null; name_hi: string | null; state?: string | null };
export type Identity = {
  body_id: string | null; newBody: NewBody | null; bodyLabel: string | null;
  program_id: string | null; programName: string | null; programLevel: string;
  subject_id: string | null; subjectName: string | null;
  year: number | null; variant: string; language: string;
  confident: boolean; reason: string; evidence: string[];
};

export const norm = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[_\-–—.,:;()/\\[\]'"`|]+/g, " ").replace(/\s+/g, " ").trim();
const has = (hay: string, needle: string) => needle.length >= 3 && ` ${hay} `.includes(` ${needle} `);
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_m, a, b) => a + b.toUpperCase()).replace(/\b(And|Of|In|The|For|With|On)\b/g, (m) => m.toLowerCase());
const bigrams = (s: string) => { const t = ` ${s} `; const o: string[] = []; for (let i = 0; i < t.length - 1; i++) o.push(t.slice(i, i + 2)); return o; };
export function similarity(a: string, b: string) {
  const A = bigrams(norm(a)), B = bigrams(norm(b)); if (!A.length || !B.length) return 0;
  const m = new Map<string, number>(); for (const x of A) m.set(x, (m.get(x) || 0) + 1);
  let hit = 0; for (const x of B) { const n = m.get(x); if (n) { hit++; m.set(x, n - 1); } }
  return (2 * hit) / (A.length + B.length);
}

// Boards, commissions and testing agencies we can recognise even before they are in the catalogue.
// Most specific first (JSSC before SSC, etc.).
type Known = NewBody & { re: RegExp; school?: boolean; programs?: Array<[RegExp, string, string]> };
const SSC_PROGRAMS: Array<[RegExp, string, string]> = [
  [/combined graduate level|\bcgl\b/, "CGL", "recruitment"], [/combined higher secondary|\bchsl\b/, "CHSL", "recruitment"],
  [/multi[ -]?tasking|\bmts\b/, "MTS", "recruitment"], [/\bgd\b|general duty/, "GD Constable", "recruitment"],
  [/central police organi[sz]ation|\bcpo\b/, "CPO", "recruitment"], [/stenographer/, "Stenographer", "recruitment"], [/selection post/, "Selection Post", "recruitment"],
];
const KNOWN: Known[] = [
  { re: /jharkhand staff selection commission|\bjssc\b/, category_id: "govt-jobs", kind: "recruiter", name: "Jharkhand Staff Selection Commission", short_name: "JSSC", name_hi: "झारखंड कर्मचारी चयन आयोग", state: "Jharkhand" },
  { re: /jharkhand public service commission|\bjpsc\b/, category_id: "govt-jobs", kind: "recruiter", name: "Jharkhand Public Service Commission", short_name: "JPSC", name_hi: "झारखंड लोक सेवा आयोग", state: "Jharkhand" },
  { re: /bihar public service commission|\bbpsc\b/, category_id: "govt-jobs", kind: "recruiter", name: "Bihar Public Service Commission", short_name: "BPSC", name_hi: "बिहार लोक सेवा आयोग", state: "Bihar" },
  { re: /union public service commission|\bupsc\b|संघ लोक सेवा आयोग/, category_id: "govt-jobs", kind: "recruiter", name: "Union Public Service Commission", short_name: "UPSC", name_hi: "संघ लोक सेवा आयोग" },
  { re: /staff selection commission|\bssc\b|कर्मचारी चयन आयोग/, category_id: "govt-jobs", kind: "recruiter", name: "Staff Selection Commission", short_name: "SSC", name_hi: "कर्मचारी चयन आयोग", programs: SSC_PROGRAMS },
  { re: /railway recruitment board|\brrb\b/, category_id: "govt-jobs", kind: "recruiter", name: "Railway Recruitment Board", short_name: "RRB", name_hi: "रेलवे भर्ती बोर्ड", programs: [[/\bntpc\b/, "NTPC", "recruitment"], [/group\s*d|level\s*1/, "Group D", "recruitment"], [/\balp\b|assistant loco/, "ALP", "recruitment"], [/\bje\b|junior engineer/, "JE", "recruitment"]] },
  { re: /institute of banking personnel selection|\bibps\b/, category_id: "govt-jobs", kind: "recruiter", name: "Institute of Banking Personnel Selection", short_name: "IBPS", name_hi: null, programs: [[/\bpo\b|probationary officer/, "PO", "recruitment"], [/clerk/, "Clerk", "recruitment"], [/\brrb\b|regional rural/, "RRB", "recruitment"], [/\bso\b|specialist officer/, "SO", "recruitment"]] },
  { re: /national testing agency|\bnta\b|joint entrance examination|\bjee\b|\bneet\b|\bcuet\b/, category_id: "entrance", kind: "exam", name: "National Testing Agency", short_name: "NTA", name_hi: "राष्ट्रीय परीक्षा एजेंसी", programs: [[/jee\s*\(?main|joint entrance examination/, "JEE Main", "entrance"], [/\bneet\b/, "NEET (UG)", "entrance"], [/\bcuet\b/, "CUET (UG)", "entrance"], [/\bugc\s*net\b|\bnet\b/, "UGC NET", "entrance"]] },
  { re: /jharkhand academic council|\bjac\b|झारखण्ड अधिविद्य परिषद|झारखंड अधिविद्य परिषद/, category_id: "school-boards", kind: "board", name: "Jharkhand Academic Council", short_name: "JAC", name_hi: "झारखंड अधिविद्य परिषद", state: "Jharkhand", school: true },
  { re: /central board of secondary education|\bcbse\b|केन्द्रीय माध्यमिक शिक्षा बोर्ड|केंद्रीय माध्यमिक शिक्षा बोर्ड/, category_id: "school-boards", kind: "board", name: "Central Board of Secondary Education", short_name: "CBSE", name_hi: "केंद्रीय माध्यमिक शिक्षा बोर्ड", school: true },
  { re: /council for the indian school certificate|\bcisce\b|\bicse\b|\bisc\b/, category_id: "school-boards", kind: "board", name: "Council for the Indian School Certificate Examinations", short_name: "CISCE", name_hi: null, school: true },
  { re: /bihar school examination board|\bbseb\b|बिहार विद्यालय परीक्षा समिति/, category_id: "school-boards", kind: "board", name: "Bihar School Examination Board", short_name: "BSEB", name_hi: "बिहार विद्यालय परीक्षा समिति", state: "Bihar", school: true },
  { re: /uttar pradesh madhyamik shiksha parishad|\bupmsp\b|माध्यमिक शिक्षा परिषद/, category_id: "school-boards", kind: "board", name: "Uttar Pradesh Madhyamik Shiksha Parishad", short_name: "UPMSP", name_hi: "उत्तर प्रदेश माध्यमिक शिक्षा परिषद", state: "Uttar Pradesh", school: true },
  { re: /board of secondary education,? rajasthan|\brbse\b/, category_id: "school-boards", kind: "board", name: "Board of Secondary Education, Rajasthan", short_name: "RBSE", name_hi: "माध्यमिक शिक्षा बोर्ड राजस्थान", state: "Rajasthan", school: true },
  { re: /board of secondary education,? madhya pradesh|\bmpbse\b/, category_id: "school-boards", kind: "board", name: "Board of Secondary Education, Madhya Pradesh", short_name: "MPBSE", name_hi: "माध्यमिक शिक्षा मंडल मध्यप्रदेश", state: "Madhya Pradesh", school: true },
  { re: /west bengal board of secondary education|\bwbbse\b/, category_id: "school-boards", kind: "board", name: "West Bengal Board of Secondary Education", short_name: "WBBSE", name_hi: null, state: "West Bengal", school: true },
  { re: /haryana board of school education|\bhbse\b/, category_id: "school-boards", kind: "board", name: "Board of School Education Haryana", short_name: "HBSE", name_hi: null, state: "Haryana", school: true },
];

const DEGREES: Array<[RegExp, string, string]> = [
  [/\bb\s?c\s?a\b/, "BCA", "ug"], [/\bb\s?b\s?a\b/, "BBA", "ug"], [/\bm\s?c\s?a\b/, "MCA", "pg"], [/\bm\s?b\s?a\b/, "MBA", "pg"],
  [/\bb\s?tech\b|bachelor of technology/, "B.Tech.", "ug"], [/\bm\s?tech\b/, "M.Tech.", "pg"], [/\bb\s?ed\b/, "B.Ed.", "ug"], [/\bll\s?b\b/, "LLB", "ug"],
  [/\bb\s?com\b|bachelor of commerce/, "B.Com.", "ug"], [/\bm\s?com\b|master of commerce/, "M.Com.", "pg"],
  [/\bb\s?sc\b|bachelor of science/, "B.Sc.", "ug"], [/\bm\s?sc\b|master of science/, "M.Sc.", "pg"],
  [/\bb\s?a\b|bachelor of arts/, "B.A.", "ug"], [/\bm\s?a\b|master of arts/, "M.A.", "pg"],
];
const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
const num = (s: string) => ROMAN[s.toLowerCase()] ?? (Number(s) || 0);

// Words that describe the exam, not the subject.
const NOISE = /\b(question|paper|papers|previous|year|pyq|pdf|examination|exam|annual|board|class|standard|std|session|semester|sem|part|theory|practical|time|allowed|hours?|maximum|max|marks?|full|code|series|set|roll|no|q\s?p|instructions?|secondary|senior|school|certificate|higher|intermediate|matric|(19|20)\d{2}(\s?\d{2,4})?|[ivx]{1,4}|\d{1,3}(st|nd|rd|th)?)\b/gi;

function schoolClass(t: string): string | null {
  if (/\b(class|std|standard|कक्षा)\s*(xii|12|12th)\b|senior (secondary|school certificate)|higher secondary|intermediate|\binter\b|इंटरमीडिएट|\bisc\b|बारहवीं/.test(t)) return "Class 12";
  if (/\b(class|std|standard|कक्षा)\s*(x|10|10th)\b|secondary school (examination|certificate)|\bmatric|मैट्रिक|माध्यमिक परीक्षा|\bicse\b|दसवीं/.test(t)) return "Class 10";
  return null;
}

function pickYear(text: string, fileName: string, now: number): number | null {
  const score = new Map<number, number>();
  const add = (y: number, w: number) => { if (y >= 1990 && y <= now) score.set(y, (score.get(y) || 0) + w); };
  for (const m of text.matchAll(/(?<!\d)((?:19|20)\d{2})\s*[-–/]\s*(\d{2,4})(?!\d)/g)) { // session 2022-23 → exam year 2023
    const a = Number(m[1]), b = m[2].length === 2 ? Math.floor(a / 100) * 100 + Number(m[2]) : Number(m[2]);
    if (b === a + 1) add(b, 2);
  }
  for (const m of text.matchAll(/\b\d{1,2}[./-]\d{1,2}[./-]((?:19|20)\d{2})\b/g)) add(Number(m[1]), 2); // exam date
  for (const m of text.matchAll(/(?<!\d)((?:19|20)\d{2})(?!\d)/g)) {
    const y = Number(m[1]); const near = text.slice(Math.max(0, m.index! - 30), m.index! + 34);
    add(y, /exam|examination|परीक्षा|session|annual|held|term/i.test(near) ? 3 : 1);
  }
  for (const m of fileName.matchAll(/(?<!\d)((?:19|20)\d{2})(?!\d)/g)) add(Number(m[1]), 1);
  let best: number | null = null, bw = 0;
  for (const [y, w] of score) if (w > bw || (w === bw && best !== null && y > best)) { best = y; bw = w; }
  return best;
}

function universityName(raw: string): string | null {
  const t = raw.replace(/\s+/g, " ");
  const a = t.match(/university of ([a-z]+(?: [a-z]+)?)/i);
  if (a) return titleCase(`University of ${a[1].replace(/\b(examination|exam|semester|b\.?a|b\.?sc)\b.*$/i, "").trim()}`);
  const m = t.match(/((?:[A-Za-z.&'-]+\s+){1,5})university\b(?:\s*,\s*([A-Za-z]+))?/i);
  if (!m) return null;
  const words = m[1].trim().split(/\s+/);
  while (words.length && /^(the|examination|exam|semester|sem|annual|b\.?a\.?|b\.?sc\.?|b\.?com\.?|m\.?a\.?|ug|pg|\d+|[ivx]+|of|and|-|:)$/i.test(words[0])) words.shift();
  if (!words.length) return null;
  return titleCase(`${words.join(" ")} University`);
}

function subjectFromHeader(head: string[], c: PaperContent): string | null {
  for (const h of head) { const m = h.match(/^(?:subject|विषय|paper(?:\s*name)?)\s*[:\-–]\s*(.{2,60})$/i); if (m) return clean(m[1]); }
  const cands = [c.title, ...head].filter(Boolean) as string[];
  for (const h of cands) {
    if (/instruction|time|marks|roll|candidate|note|attempt|answer|exam|university|council|board|commission|agency|पूर्णांक|समय|परीक्षा|परिषद|बोर्ड|आयोग|विश्वविद्यालय/i.test(h) || KNOWN.some((k) => k.re.test(norm(h)))) continue;
    const s = clean(h); if (s && s.length >= 3 && s.length <= 50 && /[a-zऀ-ॿ]{3}/i.test(s)) return s;
  }
  return null;
}
function clean(s: string): string | null {
  let x = s.replace(/\([^)]{0,30}\)|\[[^\]]{0,30}\]/g, " ").replace(/[()[\]{}|:,*]/g, " ").replace(NOISE, " ").replace(/(वार्षिक|माध्यमिक|उच्च|इंटरमीडिएट|कक्षा|विषय|सत्र|प्रश्न ?पत्र|सैद्धांतिक)/g, " ");
  for (const k of KNOWN) x = x.replace(new RegExp(k.re.source, "gi"), " ");
  for (const [re] of DEGREES) x = x.replace(new RegExp(re.source, "gi"), " ");
  x = x.replace(/\b[a-z]\b/gi, " ").replace(/\s*[-–]\s*/g, " ").replace(/\s+/g, " ").trim();
  if (!x || x.length < 3) return null;
  return x === x.toUpperCase() || x === x.toLowerCase() ? titleCase(x) : x;
}

export function identify(lines: Line[], c: PaperContent, fileName: string, cat: { bodies: CatBody[]; programs: CatProgram[]; subjects: CatSubject[] }, now = new Date().getFullYear()): Identity {
  const head = lines.filter((l) => l.page === 1).slice(0, 30).map((l) => l.text);
  const raw = `${head.join("\n")}\n${fileName.replace(/[_-]+/g, " ")}`;
  const t = norm(raw); const ev: string[] = [];

  // 1) Body: catalogue first, then known boards/commissions, then "<Name> University".
  let body: CatBody | null = null; let newBody: NewBody | null = null; let known: Known | null = null;
  for (const k of KNOWN) if (k.re.test(t) || k.re.test(raw.toLowerCase())) { known = k; break; }
  if (known) body = cat.bodies.find((b) => (b.short_name && norm(b.short_name) === norm(known!.short_name!)) || norm(b.name) === norm(known!.name)) || null;
  if (!body && !known) {
    const scored = cat.bodies.map((b) => ({ b, s: has(t, norm(b.name)) ? 3 : b.name_hi && raw.includes(b.name_hi) ? 3 : b.short_name && b.short_name.length >= 3 && has(t, norm(b.short_name)) ? 2 : 0 })).filter((x) => x.s).sort((a, b) => b.s - a.s || b.b.name.length - a.b.name.length);
    body = scored[0]?.b || null;
  }
  let uni: string | null = null;
  if (!body && !known) {
    uni = universityName(raw);
    if (uni) {
      body = cat.bodies.filter((b) => b.category_id === "universities" || /university/i.test(b.name)).map((b) => ({ b, s: similarity(b.name, uni!) })).filter((x) => x.s >= 0.8).sort((a, b) => b.s - a.s)[0]?.b || null;
      if (!body) newBody = { category_id: "universities", kind: "university", name: uni, short_name: null, name_hi: null };
    }
  }
  if (!body && known) newBody = { category_id: known.category_id, kind: known.kind, name: known.name, short_name: known.short_name, name_hi: known.name_hi, state: known.state || null };
  const bodyLabel = body ? body.short_name || body.name : newBody ? newBody.short_name || newBody.name : null;
  if (bodyLabel) ev.push(`body: ${bodyLabel}`);

  // 2) Class / course.
  const isUni = Boolean(uni) || newBody?.kind === "university" || Boolean(body && (body.category_id === "universities" || /university/i.test(body.name)));
  let programName: string | null = null; let programLevel = "other";
  if (known?.programs) { for (const [re, n, lv] of known.programs) if (re.test(t)) { programName = n; programLevel = lv; break; } }
  if (!programName && (known?.school || (body && body.category_id === "school-boards"))) { programName = schoolClass(t); programLevel = "school"; }
  if (!programName && isUni) for (const [re, n, lv] of DEGREES) if (re.test(t)) { programName = n; programLevel = lv; break; }
  if (programName && known === KNOWN.find((k) => k.short_name === "SSC")) { const tier = t.match(/tier\s*(i{1,3}|[1-3])\b/); if (tier) programName = `${programName} Tier-${"I".repeat(num(tier[1]))}`; }
  const bodyId = body?.id || null;
  let program: CatProgram | null = null;
  const progs = bodyId ? cat.programs.filter((p) => p.body_id === bodyId) : [];
  if (programName) program = progs.find((p) => norm(p.name) === norm(programName!)) || progs.map((p) => ({ p, s: similarity(p.name, programName!) })).filter((x) => x.s >= 0.85).sort((a, b) => b.s - a.s)[0]?.p || null;
  if (!program && !programName && progs.length) { // the catalogue may already name it ("Civil Services (Preliminary)")
    program = progs.filter((p) => has(t, norm(p.name))).sort((a, b) => b.name.length - a.name.length)[0] || (progs.length === 1 ? progs[0] : null);
  }
  if (program) programName = program.name;
  if (programName) ev.push(`course: ${programName}`);

  // 3) Subject.
  let subject: CatSubject | null = null; let subjectName: string | null = null;
  const subs = program ? cat.subjects.filter((s) => s.program_id === program!.id) : [];
  const inText = subs.filter((s) => has(t, norm(s.name)) || (s.code && s.code.length >= 3 && has(t, norm(s.code)))).sort((a, b) => b.name.length - a.name.length)[0];
  if (inText) subject = inText;
  else {
    subjectName = subjectFromHeader(head, c);
    if (!subjectName && (programLevel === "recruitment" || programLevel === "entrance")) subjectName = "Full paper";
    if (subjectName) { const close = subs.map((s) => ({ s, v: similarity(s.name, subjectName!) })).filter((x) => x.v >= 0.86).sort((a, b) => b.v - a.v)[0]; if (close) subject = close.s; }
  }
  if (subject) subjectName = subject.name;
  if (subjectName) ev.push(`subject: ${subjectName}`);

  // 4) Year, session, language.
  const year = pickYear(raw, fileName, now);
  if (year) ev.push(`year: ${year}`);
  const parts: string[] = [];
  const sem = t.match(/\bsem(?:ester)?\s*(i{1,3}|iv|vi{0,3}|v|[1-8])\b/) || t.match(/\b(i{1,3}|iv|vi{0,3}|v|[1-8])(?:st|nd|rd|th)?\s*sem(?:ester)?\b/);
  if (sem && isUni) parts.push(`Semester ${num(sem[1])}`);
  else { const part = isUni ? t.match(/\bpart\s*(i{1,3}|[1-3])\b/) : null; if (part) parts.push(`Part ${num(part[1])}`); }
  if (/compartment|supplementary|पूरक/.test(t)) parts.push(/supplementary/.test(t) ? "Supplementary" : "Compartment");
  const shift = t.match(/\bshift\s*(i{1,3}|[1-3])\b/); if (shift) parts.push(`Shift ${num(shift[1])}`);
  const date = programLevel === "recruitment" || programLevel === "entrance" ? raw.match(/\b(\d{1,2})[./-](\d{1,2})[./-]((?:19|20)\d{2})\b/) : null;
  if (date) parts.push(`${date[1].padStart(2, "0")}-${date[2].padStart(2, "0")}-${date[3]}`);
  const variant = parts.length ? parts.join(" · ") : "Main exam";
  const language = c.lang === "hi" ? "Hindi" : c.lang === "bi" ? "Bilingual" : "English";

  const missing: string[] = [];
  if (!body && !newBody) missing.push("board / university / exam not recognised");
  if (!programName) missing.push("class / course not recognised");
  if (!subjectName) missing.push("subject not recognised");
  if (!year) missing.push("year not found");
  return {
    body_id: bodyId, newBody: body ? null : newBody, bodyLabel,
    program_id: program?.id || null, programName, programLevel: program ? programLevel : programLevel,
    subject_id: subject?.id || null, subjectName,
    year, variant, language, confident: missing.length === 0, reason: missing.join(", "), evidence: ev,
  };
}
