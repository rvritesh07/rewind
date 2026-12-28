// One course, one entry. Papers print the same course in many ways ("B.Ed. (Spl. Edn.) DEGREE EXAMINATION", "Bachelor of Arts
// (B.A.)"), and often print something that is no course at all ("Sem-V", "Core-III", "Hist", a folder called "PYQs"). Everything
// that files papers by itself (crawler, uploads, AI review) asks pickCourse, so a university's own course is used whenever it
// has it, and a new one is only made for a real degree, diploma or certificate.

const LONG: [RegExp, string][] = [
  [/\b(master|bachelor)s?\b/g, "$1"], [/\bbachelor of (computer applications?)\b/g, "bca"], [/\bbachelor of business administration\b/g, "bba"], [/\bmaster of computer applications?\b/g, "mca"], [/\bmaster of business administration\b/g, "mba"],
  [/\bbachelor of (arts?|science|commerce|education|technology|engineering|pharmacy|laws?)\b/g, "b$1"], [/\bmaster of (arts?|science|commerce|education|technology|engineering|pharmacy|laws?)\b/g, "m$1"],
  [/\b([bm])arts?\b/g, "$1a"], [/\b([bm])science\b/g, "$1sc"], [/\b([bm])commerce\b/g, "$1com"], [/\b([bm])education\b/g, "$1ed"], [/\b([bm])technology\b/g, "$1tech"], [/\b([bm])engineering\b/g, "$1e"], [/\b([bm])pharmacy\b/g, "$1pharm"], [/\bblaws?\b/g, "llb"], [/\bmlaws?\b/g, "llm"],
  [/\b(post ?graduate|pg) (dip|diploma)\b/g, "pgdiploma"], [/\bundergraduate\b|\bfyugp\b/g, "ug"], [/\bpost ?graduate\b/g, "pg"], [/\bhonou?rs?\b/g, "hons"], [/\bprogramm?e?\b/g, "prog"],
  [/\b(spl|special|sp)( (edn|edu|ed|education))?\b/g, "sped"], [/\bdesigning\b/g, "design"], [/\bcertificates\b/g, "certificate"], [/\baccupressure\b/g, "acupressure"],
];
// words around a course's name that don't tell two courses apart
const NOISE = /\b(degrees?|exam(ination)?s?|courses?|question|papers?|sem(ester)?s?|non|part|first|second|third|fourth|fifth|sixth|year|yr|onwards|cbcs|nep|locf|new|old|main|back|regular|annual|in|of|and|the|for|vi|id|mr|vi id|(19|20)\d\d|[ivx]+|\d+)\b/g;
const COURSE = /^(ba|bsc|bcom|bba|bca|bed|btech|be|barch|bpharm|bds|bfa|bpa|bvoc|bdes|blit|blib|blis|blibisc|blisc|bped|bsw|bhms|bams|bums|bpt|bttm|llb|llm|mbbs|md|ms|ma|msc|mcom|mba|mca|med|mtech|me|march|mpharm|mfa|mpa|mvoc|mdes|mlib|mlis|mlibisc|mlisc|mped|msw|mphil|phd|diploma|certificate|dfa|dped|deled|pgdiploma|pgd[a-z]{1,4}|ug|pg|class)$/;

const flat = (x: string) => {
  let t = ` ${x.toLowerCase().replace(/&/g, " and ").replace(/\(h\)/g, " hons ").replace(/['’]s\b/g, "")} `;
  t = t.replace(/\b((?:[a-z]\.\s?|[a-z]{2,5}\.)+[a-z]{0,5})(?=[^a-z]|$)/g, (m) => (/^[bmdlpu]/.test(m) ? `${m.replace(/[.\s]/g, "")} ` : m)); // "b.lib.i.sc." → "blibisc"
  t = t.replace(/[^a-z0-9ऀ-ॿ஀-௿]+/g, " ").replace(/\b([bm]) (a|sc|com|ed|tech|e|pharm|b a|c a|phil|p ed|f a|p a|voc|des|s w)\b/g, (_m, a: string, b: string) => a + b.replace(/ /g, ""));
  for (const [re, to] of LONG) t = t.replace(re, to);
  return t.replace(/\s+/g, " ").trim();
};
/** The same course in any spelling → the same key; "" when the text names no course ("Second Semester", "DEGREE"). */
export function courseKey(name: string): string {
  // a school class is its number: "Class 12" and "Class XII" are one course, "Class 10" another
  const cls = flat(name).replace(/\bclass (\d+|ix|xi{0,2})(st|nd|rd|th)?\b/g, (_m, n: string) => `class${({ ix: 9, x: 10, xi: 11, xii: 12 } as Record<string, number>)[n] || n}`);
  const w = cls.replace(NOISE, " ").split(" ").filter(Boolean);
  return [...new Set(w)].filter((x) => x !== "prog" || !w.some((y) => /diploma|certificate/.test(y))).sort().join(" "); // Delhi's "B.A. (Programme)" is its own course
}
/** Does it name a degree, diploma or certificate? "Hist", "Core-III", "PYQs" and "KK" don't. */
export const isCourse = (name: string) => flat(name).split(" ").some((w) => COURSE.test(w));

/** How a new course is written: "DIPLOMA IN FASHION DESIGNING EXAMINATION" → "Diploma in Fashion Designing". */
export function courseName(raw: string): string {
  let t = raw.replace(/\s+/g, " ").replace(/[\s(\[\-–]*\b(cbcs|sem(ester)?)\b.*$/i, "").replace(/\b(degree|examinations?|exam|question papers?)\b/gi, " ").replace(/\s+/g, " ").replace(/^[\s\-–·.,]+|[\s\-–·,]+$/g, "").trim();
  if (t.length > 6 && t === t.toUpperCase() && /[A-Z]{5}/.test(t)) t = t.toLowerCase().replace(/(^|[\s(.])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase()).replace(/\b(And|Of|In|The|For|With|To)\b/g, (m) => m.toLowerCase());
  return t.slice(0, 80);
}

type Opt = { id: string; name: string };
const ARTS = /^(hist|eco|eng|geog|pol|hindi|hin\b|soc|phil|psy|santhali|bengali|urdu|sanskrit|home sc|music|anthrop)/i, SCI = /^(phy|chem|zoo|bot|math|geol|computer|stat|electronics)/i, COM = /^(com\b|commerce|accountan)/i;
/**
 * The course a paper belongs to: one the university has, else a new real one, else null (a person or the student says).
 * `said` is what the paper or its folder calls the course; `subject` helps with SKMU's "KK" papers, which name none.
 */
export function pickCourse(said: string, programs: Opt[], subject = ""): { id: string } | { make: string } | null {
  const same = programs.find((p) => p.name.trim().toLowerCase() === said.trim().toLowerCase() && isCourse(p.name)); if (same) return { id: same.id };
  if (!isCourse(said)) {
    const deg = /\bkk\b/i.test(said) ? (COM.test(subject) ? "bcom" : ARTS.test(subject) ? "ba" : SCI.test(subject) ? "bsc" : "") : "";
    const p = deg && programs.find((x) => courseKey(x.name) === deg); return p ? { id: p.id } : null;
  }
  const k = courseKey(said), hit = programs.find((p) => courseKey(p.name) === k); if (hit) return { id: hit.id };
  return { make: courseName(said) };
}
