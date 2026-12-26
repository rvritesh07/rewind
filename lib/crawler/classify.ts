import type { Link, ProgramRow, Rule, Source, SubjectRow, Suggestion } from "./types";
import { parseSubjectName, subjectKey, withSet } from "../subjectName";

const GENERIC = /^(download|click here|click|here|view|pdf|zip|link|open|file|question paper|qp|answer key|marking scheme|\d+(\.\d+)?\s*(kb|mb))$/i;
// "B.Sc" and "BSc" have to read the same. Dots used to become spaces like any other punctuation, so a course written
// with them in the catalogue ("B.Sc") normalised to "b sc" while the same course in a university's link text ("BSc")
// became "bsc", and the two never matched — which is most of why papers pile up as "class/course not recognised".
// Only abbreviations are collapsed (one or two letters, then a dot): "example.com" and ordinary prose are untouched.
const DOTTED = /\b(?:[a-z]{1,2}\.){1,3}[a-z]{0,4}\b/g;
export const norm = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(DOTTED, (m) => m.replace(/\./g, "")).replace(/[_\-–—.,:;()/\\[\]]+/g, " ").replace(/\s+/g, " ").trim();
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|In|The|For|With)\b/g, (m) => m.toLowerCase()) : s);
const bigrams = (s: string) => { const t = ` ${s} `; const out: string[] = []; for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2)); return out; };
export function similarity(a: string, b: string) {
  const A = bigrams(norm(a)), B = bigrams(norm(b)); if (!A.length || !B.length) return 0;
  const m = new Map<string, number>(); for (const x of A) m.set(x, (m.get(x) || 0) + 1);
  let hit = 0; for (const x of B) { const n = m.get(x); if (n) { hit++; m.set(x, n - 1); } }
  return (2 * hit) / (A.length + B.length);
}
/** A name read off a scan → the listed name it means ("Compuier Networks" → "Computer Networks"), or null. I, II, III must agree. */
export function snapName(read: string, names: string[]): string | null {
  const part = (x: string) => norm(x.replace(/\s*\(.*$/, "")).replace(/\badvance\b/g, "advanced").replace(/^(program|open) elective( ii)? /, ""), num = (x: string) => /\b(i{1,3}|iv)$/.exec(part(x))?.[0] || "";
  const same = names.find((n) => norm(n) === part(read)); if (same) return same;
  let best: string | null = null, top = 0.84; // the closest wrong pair of real names ("Digital / Optical Communication") scores 0.8
  for (const n of names) { if (num(n) !== num(read)) continue; const d = similarity(part(n), part(read)); if (d > top) { top = d; best = n; } }
  // "Mathematics Hi": a short ending that isn't the listed name's own is a misread I, II or III
  const last = (x: string) => part(x).split(" ").pop()!;
  return best && last(read).length < 4 && last(read) !== last(best) ? null : best;
}
const fileStem = (url: string, entry = "") => {
  const raw = entry || decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
  return raw.replace(/\.[a-z0-9]+$/i, "").split("/").pop()!;
};
const test = (re: string, s: string) => { try { return new RegExp(re, "i").test(s); } catch { return false; } };

// File addresses made of random ids ("…/565B8917-C6E6-42D5-83A4-90FBE9C54A77.pdf") can contain a year-like group of digits.
const RANDOM_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
// headingFirst: on pages read with a label column or a site reader the heading is the exam's own name ("… Exam-2023"), which
// beats a folder name in the address ("…/CCSE Main Exam Advt. NO. 01-2024 …/").
// A year written as the exam's date ("Exam October-2022", "SeptOct-2022", "Session 2021") is the paper's year. It beats a
// bare folder year in the address, which is often when the file was put online ("…/old-question-papers/2024/…").
const EXAM_YEAR = /(?:exam(?:ination)?s?|session|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[\s.,\-–/]*((?:19|20)\d{2})(?!\d)/gi;
export function pickYear(item: Link, entry: string, minYear: number, maxYear: number, headingFirst = false): number | null {
  const path = decodeURIComponent(new URL(item.url).pathname).replace(RANDOM_ID, " ");
  // most specific first: the file inside a ZIP, the address, the link; a heading can be a folder trail ("2021 exams > 2022
  // exams > …"), so its last exam date counts
  for (const p of [entry, path, item.link_text, item.heading, item.row_text]) {
    const ys = [...(p || "").matchAll(EXAM_YEAR)].map((m) => Number(m[1])).filter((y) => y >= minYear && y <= maxYear);
    if (ys.length) return p === item.heading ? ys[ys.length - 1] : ys[0];
  }
  // the file's own name inside a ZIP ("Counseling Question paper 2022.pdf") beats the ZIP's folder
  const pools = headingFirst ? [entry, item.heading, path, item.row_text, item.link_text] : [entry, path, item.heading, item.row_text, item.link_text];
  for (const p of pools) {
    for (const m of (p || "").matchAll(/(?<!\d)(19|20)\d{2}(?!\d)/g)) { const y = Number(m[0]); if (y >= minYear && y <= maxYear) return y; }
  }
  return null;
}

// Best human-readable subject name from the link, its row or the file name.
// Third-party link text looks like "CBSE Class 12 Physics 2024 Question Paper PDF (Solved)": keep "Physics".
const NOISE = /\b(cbse|icse|isc|jac|bseb|up\s*board|ssc|cgl|chsl|board|class|std\.?|standard|grade|x{0,1}i{1,3}|xii|x|10th|12th|\d{1,2}(st|nd|rd|th)?|(19|20)\d{2}(-\d{2,4})?|previous|year|years|pyq|question|questions|paper|papers|pdf|download|free|solved|with|solutions?|answers?|official|tier|shift|exam|examination|board\s*exam|set\s*\d+|term\s*[12]|full|latest|new|hindi\s*medium|english\s*medium)\b/gi;
function cleanSubject(raw: string) {
  const s = raw.replace(/\s+/g, " ").trim();
  if (!/\b(question|paper|pdf|previous|pyq|class|board)\b/i.test(s)) return s; // already a plain subject name
  const c = s.replace(/[()\[\]|:,]/g, " ").replace(NOISE, " ").replace(/\s*[-–]\s*/g, " ").replace(/\s+/g, " ").trim();
  return c || s;
}

export function subjectName(item: Link, entry = ""): string | null {
  const cands: string[] = [];
  if (item.link_text && !GENERIC.test(item.link_text.trim())) cands.push(item.link_text);
  if (item.row_text) {
    const first = item.row_text.split(" · ")[0].replace(/\b(download|view|pdf|zip|rar)\b.*$/i, "").replace(/\d+(\.\d+)?\s*(kb|mb|gb)\b/gi, "").trim();
    if (first && !GENERIC.test(first)) cands.push(first);
  }
  const stem = fileStem(item.url, entry).replace(/^[\d\s_\-]+(?=[a-z])/i, "").replace(/(19|20)\d{2}/g, "").replace(/[_\-]+/g, " ").trim();
  if (stem) cands.push(stem);
  for (const c of cands) { const s = cleanSubject(c); if (s.length >= 2 && s.length <= 80 && /[a-z]/i.test(s)) return titleCase(s); }
  return null;
}

// Names written next to links on exam-body pages ("General Studies Paper - I", "Animal Hus. and Vet. Sc. Paper-II (Main)"):
// tidied, never cut down — "Paper I" and "Paper II" stay two subjects.
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const ABBR: Array<[RegExp, string]> = [[/\bLit\b\.?/gi, "Literature"], [/\bEngg\b\.?/gi, "Engineering"], [/\bHusb?\b\.?/gi, "Husbandry"], [/\bVet\b\.?/gi, "Veterinary"],
  [/\bSc\b\.?/g, "Science"], [/\bAdmn\b\.?/gi, "Administration"], [/\bG\.\s?S\.?(?=\s|$|\))/g, "General Studies"], [/\bG\.\s?K\.?(?=\s|$|\))/g, "General Knowledge"],
  [/\bGS\b/gi, "General Studies"], [/\bPshycology\b/gi, "Psychology"], [/\bPhilosphy\b/gi, "Philosophy"], [/\bGereral\b/gi, "General"],
  [/\bEvidance\b/gi, "Evidence"], [/\bMath\w*tics\b/gi, "Mathematics"], [/\bMechnical\b/gi, "Mechanical"], [/\bLaguage\b/gi, "Language"],
  [/\bLitrature\b/gi, "Literature"], [/\bGloblization\b/gi, "Globalization"], [/\benviroment\b/gi, "Environment"], [/\bVaterinary\b/gi, "Veterinary"],
  [/\bIndia Penal\b/gi, "Indian Penal"], [/\bLanguage ad\b/gi, "Language and"], [/\bGENEARAL\b/gi, "General"], [/\bMinor Act\b/gi, "Minor Acts"], [/\bCdpo\b/g, "CDPO"]];
export function tidyLabel(raw: string) {
  let t = raw.replace(/\.pdf$/i, "").replace(/_+/g, " ").replace(/\s+/g, " ").trim();
  // course codes ("BCS-011", "MAHI-506", "EC-03") stay as printed: set aside while the case is tidied
  const codes: string[] = [];
  t = t.replace(/\b(?!(?:PAPER|PART|SET|UNIT|CLASS|SEM|SECTION|GROUP|TERM|SHIFT)\b)[A-Z]{2,8}(?:\s?-\s?|\()?\d{1,5}(?:[A-Z]\d?)?\)?(?=[\s,.;:/)_]|$)/g, (m) => { codes.push(m); return `\u0000${codes.length - 1}\u0000`; });
  // shouted names ("CIVIL ENGINEERING PAPER-2-SUBJECTIVE") in normal case; Roman numerals stay
  const letters = t.replace(/[^A-Za-z]/g, ""); const upper = t.replace(/[^A-Z]/g, "").length;
  if (letters.length && upper / letters.length > 0.7) t = t.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|In|The|For|With|To)\b/g, (m) => m.toLowerCase()).replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix)\b/g, (m) => m.toUpperCase());
  else t = t.replace(/\b[A-Z]{4,}\b/g, (w) => (/^[IVXL]+$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())); // "(SUBJECTIVE)"; short ones (HO, MCA) stay
  t = t.replace(/^question\s+paper\s+(of|for)\s+/i, "").replace(/\(\s*main\s*\)\s*$/i, "").replace(/\s*[-–]\s*compulsory\s+paper\s*$/i, "");
  t = t.replace(/\bpaper\s*[-–:]?\s*([ivx]+|\d{1,2})\b/gi, (_m, n: string) => `Paper ${/^\d+$/.test(n) ? ROMAN[Number(n)] || n : n.toUpperCase()}`);
  t = t.replace(/\s*[-–]\s*([IVX]+)\s*$/, " Paper $1"); // "Commerce and Accountancy -II" → "… Paper II"
  for (const [re, to] of ABBR) t = t.replace(re, to);
  t = t.replace(/\s+/g, " ").replace(/^[\s\-–·.,]+|[\s\-–·.,]+$/g, "").trim();
  t = t.replace(/(?<=\S )(And|Of|In|The|For|With|To)(?= )/g, (w) => w.toLowerCase()); // "Animal Husbandry And …" → "and"
  t = t.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => codes[Number(i)]);
  return t.charAt(0).toUpperCase() + t.slice(1);
}
// subject_rules: the first rule whose pattern matches the paper's name (tidied: "Paper-1" reads "Paper I") gives the subject
// ("$1" = the first group).
// A rule with program_id only applies to papers filed under that class / course / exam.
export function ruleSubject(src: Source, label: string, programId: string | null, url = ""): string | null {
  let path = ""; try { path = decodeURIComponent(new URL(url).pathname); } catch { /* no address */ }
  for (const r of src.subject_rules || []) {
    if (!r.subject || (r.program_id && r.program_id !== programId)) continue;
    let m: RegExpExecArray | null = null; try { m = new RegExp(r.match, "i").exec(r.on === "url" ? path : tidyLabel(label)); } catch { continue; }
    if (m) return tidyLabel(r.subject.replace(/\$(\d)/g, (_x, i: string) => m![Number(i)] || ""));
  }
  return null;
}

export function classify(item: Link, entry: string, src: Source, programs: ProgramRow[], subjects: SubjectRow[], now = new Date().getFullYear()): Suggestion {
  const ctx = `${decodeURIComponent(item.url)} ${item.heading} ${item.row_text} ${item.link_text} ${entry}`;
  // Program: explicit rules → default → name found in the text.
  let program_id: string | null = null;
  for (const r of src.program_rules as Rule[]) if (r.program_id && r.program_id !== "@heading" && test(r.match, ctx)) { program_id = r.program_id; break; }
  if (!program_id) program_id = src.default_program_id;
  // whole words only: a course called "GE" must not match "pages" or "college"
  if (!program_id) { const n = ` ${norm(ctx)} `; const hit = programs.filter((p) => norm(p.name).length > 1 && n.includes(` ${norm(p.name)} `)).sort((a, b) => b.name.length - a.name.length)[0]; program_id = hit?.id || null; }
  // Variant: rules → default, plus the file name when a ZIP holds several sets.
  let variant = src.default_variant || "Main exam";
  const groups = (re: string) => { try { return new RegExp(re, "i").exec(ctx); } catch { return null; } };
  for (const r of src.variant_rules as Rule[]) {
    if (!r.variant) continue; const m = groups(r.match);
    if (m) { variant = r.variant.replace(/\$(\d)/g, (_x, i: string) => m[Number(i)] || "").replace(/\s+/g, " ").trim(); break; }
  }
  let language: string | undefined;
  for (const r of src.variant_rules as Rule[]) if (r.language && test(r.match, ctx)) { language = r.language; break; }
  let year = pickYear(item, entry, src.min_year || 1990, now, !!(src.label_selector || src.adapter));
  // a session rule can also carry the year, for exams named by number ("68th Combined Competitive Examination" → 2023)
  // year 0 = the exam's year is not known for sure: the paper waits in the Inbox instead of taking the year in its notice number
  // year "$1" = taken from the pattern ("UCEED_(20\d\d)_Question" when the address also holds the site's own year)
  for (const r of src.variant_rules as Rule[]) {
    if (r.year === undefined || r.year === null || r.year === "") continue; const m = groups(r.match); if (!m) continue;
    if (typeof r.year === "number") { year = r.year || null; break; }
    const y = Number(String(r.year).replace(/\$(\d)/g, (_x, i: string) => m[Number(i)] || ""));
    year = Number.isInteger(y) && y >= 1950 && y <= now ? y : null; break;
  }
  // pages read with a label column (or a site reader) name each paper exactly: use that name, tidied, instead of guessing
  const labelled = !!(src.label_selector || src.adapter);
  const name = ruleSubject(src, item.link_text || "", program_id, item.url) || (labelled && item.link_text ? tidyLabel(item.link_text) || null : subjectName(item, entry));
  // file names often carry the paper code and set ("3-2(Mathematics Standard)"): the set goes to the session label and
  // the subject keeps its proper name, so new uploads land on the existing subject instead of making a new one per set
  const parsed = name ? parseSubjectName(name) : null;
  if (parsed?.set) variant = withSet(variant, parsed.set);
  const name2 = parsed?.name || name;
  let subject_id: string | null = null; let best = 0;
  if (program_id && name2) {
    const n = norm(name2); const key = subjectKey(name2);
    for (const s of subjects.filter((x) => x.program_id === program_id)) {
      // Exact names only on labelled pages: "General Studies Paper I" and "… Paper II" (or Hindi / Urdu literature) look
      // almost alike to a fuzzy match, but are different papers. Guessed names may still match loosely.
      const score = norm(s.name) === n || subjectKey(s.name) === key || (!labelled && s.code && norm(ctx).includes(norm(s.code))) ? 1 : labelled ? 0 : similarity(s.name, name2);
      if (score > best) { best = score; subject_id = s.id; }
    }
    if (best < 0.86) subject_id = null;
  }
  const reasons: string[] = [];
  if (!program_id) reasons.push("class/course not recognised");
  if (!year) reasons.push("year not found");
  if (!subject_id && !(src.auto_create_subjects && name2)) reasons.push("subject not recognised");
  return { program_id, subject_id, subject_name: subject_id ? null : name2, year, variant, ...(language ? { language } : {}), confident: reasons.length === 0, reason: reasons.join(", ") };
}
