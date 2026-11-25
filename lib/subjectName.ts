// University short forms: "Phy (MN - 1A) (MN-1A)" → "Physics (MN-1A)", "Hist (504) (HIST-504)" → "History (HIST-504)".
const SHORT: Array<[RegExp, string]> = [
  [/^Phy\b\.?/i, "Physics"], [/^Chem\b\.?/i, "Chemistry"], [/^Eco\b\.?/i, "Economics"], [/^Hist\b\.?/i, "History"],
  [/^Eng\b\.?/i, "English"], [/^Bot\b\.?/i, "Botany"], [/^Zool?\b\.?/i, "Zoology"], [/^Phil\b\.?/i, "Philosophy"],
  [/^Maths?\b\.?(?!\s+(standard|basic))/i, "Mathematics"], [/^Pol\.?\s?Sc\.?\b|^Polsc\b/i, "Political Science"], [/^Geog\b\.?/i, "Geography"],
  [/^Soc\b\.?/i, "Sociology"], [/^Psy\b\.?/i, "Psychology"], [/^Dig\.? Edu\b\.?/i, "Digital Education"], [/^English Comp$/i, "English Composition"],
];
function tidyCodes(t: string) {
  t = t.replace(/\(\s*([A-Za-z]+)\s*-\s*([0-9IVX]+[A-Z]?)\s*\)/g, "($1-$2)"); // "(MN - 1A)" → "(MN-1A)"
  t = t.replace(/\(([^()]+)\)\s*\(\1\)/g, "($1)"); // a code written twice
  t = t.replace(/\((\d+)\)\s*\(([A-Z]+-\1)\)/g, "($2)"); // "(303) (CHEM-303)" → "(CHEM-303)"
  return t.replace(/\(GE-IV\)\s*\(GE-4\)/g, "(GE-4)");
}

// One place that turns whatever a file name, a crawler or an upload calls a subject into the name students should see.
// Official board file names carry paper codes and set numbers ("1 2-4-1 English (Lang. & Lit.) (1)", "3-2(Mathematics
// Standard)", "33A Hin Music Mel Instru"). Those belong to the paper (its set → the session label) or to the subject's
// code — never to the subject name, or every set becomes its own "subject" in the finder. (University paper codes like
// "Mathematics (201)" stay: there the code tells two different papers apart.)

export type CleanSubject = { name: string; set?: string; code?: string };

// question-paper series codes for subjects whose files only say "2-1" (the set) and not the series
const SERIES: Record<string, string> = { "mathematics standard": "30", "mathematics basic": "430", "science": "31", "social science": "32" };

// spelling slips and short forms seen in official file names → the subject's proper name
const ALIAS: Record<string, string> = {
  "maths": "Mathematics", "maths standard": "Mathematics Standard", "maths basic": "Mathematics Basic",
  "english l & l": "English Language and Literature", "english l&l": "English Language and Literature", "english (lang. & lit.)": "English Language and Literature", "english lang. & lit.": "English Language and Literature", "english language & literature": "English Language and Literature",
  "english(comm)": "English Communicative", "english (comm)": "English Communicative", "english comm": "English Communicative",
  "social sc.": "Social Science", "social sc": "Social Science",
  "artificial intelleigence": "Artificial Intelligence", "banking insurance": "Banking and Insurance", "beauty wellness": "Beauty and Wellness",
  "computer application": "Computer Applications", "design thinking innovation": "Design Thinking and Innovation", "electronics hardware": "Electronics and Hardware",
  "element book keeping": "Elements of Book Keeping and Accountancy", "elements of book-keeping and accountancy": "Elements of Book Keeping and Accountancy",
  "elements business comm": "Elements of Business", "elugu telangana": "Telugu Telangana", "foundation skills for sciences h e": "Foundation Skills for Sciences",
  "foundation skills sciences": "Foundation Skills for Sciences", "gujrati": "Gujarati", "introduction tourism": "Introduction to Tourism", "marketing sales": "Marketing and Sales",
  "multi media": "Multimedia", "paintaing theory": "Painting", "tibetain": "Tibetan", "hindutani music vocal": "Hindustani Music Vocal", "music hindustani vocal theory": "Hindustani Music Vocal",
  "music hindustani vocal": "Hindustani Music Vocal", "hin music mel instru": "Hindustani Music Melodic Instruments", "hindustani music (mi)": "Hindustani Music Melodic Instruments",
  "hindustani music melodic inst": "Hindustani Music Melodic Instruments", "hindustani music mel ins": "Hindustani Music Melodic Instruments", "hindustani music mel inst": "Hindustani Music Melodic Instruments",
  "hindustani music melodic insmts": "Hindustani Music Melodic Instruments", "hindustani music melodic instuments": "Hindustani Music Melodic Instruments",
  "hindustani music (pi)": "Hindustani Music Percussion Instruments", "hindustani music perc inst": "Hindustani Music Percussion Instruments", "hindustani music percussion inst": "Hindustani Music Percussion Instruments",
  "carnatic music mel inst": "Carnatic Music Melodic Instruments", "carnatic music melodic": "Carnatic Music Melodic Instruments", "carnatic music inst. mel.": "Carnatic Music Melodic Instruments",
  "carnatic music melodic instru": "Carnatic Music Melodic Instruments", "carnatic music percussion inst": "Carnatic Music Percussion Instruments", "carnatic music inst. per.": "Carnatic Music Percussion Instruments",
  "urdu a": "Urdu Course A", "urdu b": "Urdu Course B", "air conditionng refrigeration": "Air Conditioning and Refrigeration", "applied math": "Applied Mathematics",
  "bharatnatayam dance": "Bharatanatyam Dance", "early childhood care & education": "Early Childhood Care and Education", "early childhood care educaiton": "Early Childhood Care and Education",
  "food nutrition": "Food Nutrition and Dietetics", "food nutrition & dietetics": "Food Nutrition and Dietetics", "hindi (elective)": "Hindi Elective",
  "knowledge tradubg": "Knowledge Tradition and Practices of India", "ktpi": "Knowledge Tradition and Practices of India", "dance kuchipudi": "Kuchipudi Dance", "kuchipudii dance": "Kuchipudi Dance",
  "library info science": "Library and Information Science", "library information sciene": "Library and Information Science", "national cadet corps ncc": "NCC",
  "office procedures practices": "Office Procedures and Practices", "typography computer": "Typography and Computer Applications", "typography computer applications": "Typography and Computer Applications",
  "malayalam x": "Malayalam", "mathematics for vi": "Mathematics for VI Candidates", "maths basic for vi candidates": "Mathematics Basic for VI Candidates",
  "maths standard for vi candidates": "Mathematics Standard for VI Candidates", "maths standard for visually impaired": "Mathematics Standard for VI Candidates",
  "maths standard punjabi version": "Mathematics Standard Punjabi Version", "maths standard for vi candidates punjabi version": "Mathematics Standard for VI Candidates Punjabi Version",
  "science for vi punjabi version": "Science for VI Candidates Punjabi Version",
};
const ALIAS_N = new Map(Object.entries(ALIAS).map(([k, v]) => [k.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim(), v]));
// "30(B)" style codes (the paper for visually impaired candidates) when the file gives nothing else
const BY_CODE: Record<string, string> = { "30": "Mathematics Standard", "56": "Chemistry", "65": "Mathematics" };
const KEEP_CAPS = new Set(["NCC", "IT", "ITES", "VI", "KTPI", "AI", "GST", "II", "III", "IV", "I", "B.Ed", "LLM"]);
const titleCase = (s: string) => s.split(/(\s+|-|\/)/).map((w) => (/^[A-Z][A-Z.&]+$/.test(w) && !KEEP_CAPS.has(w) ? w[0] + w.slice(1).toLowerCase() : w)).join("");
const norm = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9ऀ-ॿ]+/g, " ").trim();

export function parseSubjectName(raw: string): CleanSubject {
  let s = String(raw || "").replace(/\s+/g, " ").trim();
  let set: string | undefined; let code: string | undefined; let vi = false;
  s = s.replace(/\.pdf\b.*$/i, "").replace(/\s*\(\d\)\s*$/, "").trim();                    // "...Version.Pdf 1", "... (1)"
  s = s.replace(/MATHEMATICS\s*\(BASIC\)/i, "Mathematics Basic").replace(/\bMaths\s*\((Standard|Basic)\)/i, "Mathematics $1");
  let m = s.match(/^\d\s+(\d+)-(\d+)-(\d+)\s+(.*)$/);                                      // "1 2-4-1 English …" → set 2/4/1
  if (m) { set = `${m[1]}/${m[2]}/${m[3]}`; s = m[4]; }
  m = !set ? s.match(/^(\d)-(\d)\s*(?:P-)?(.*)$/) : null;                           // "3-2(Mathematics Standard)", "1-1P-Maths …", "2-2 Science"
  if (m && /[a-z]/i.test(m[3])) { set = `${m[1]}/${m[2]}`; s = m[3].trim(); }
  m = s.match(/^(\d+)\(B\)\s*(.*)$/i); if (m) { vi = true; code = code || m[1]; s = m[2].trim() || BY_CODE[m[1]] || ""; if (m[1] === "30" && /^mathematics$/i.test(s)) s = "Mathematics Standard"; } // "30(B) Mathematics" = the paper for visually impaired candidates
  m = s.match(/^(\d+[A-Z])\s+(.*)$/); if (m) { code = code || m[1]; s = m[2]; }             // "33A Hindustani Music", "5A Urdu A"
  s = s.replace(/^B(?:-\d+)?\s+/, "");                                                      // "B Maths Basic …", "B-5 Maths …"
  s = s.replace(/\s+(?:X|XII|Cl\.?\s?1[02]|E2\s+(?:X|10|12))$/i, "").replace(/\.\s*$/, "").replace(/\s*\.\s+/g, " ").trim(); // "… X", "… Cl.10", "… E2 10"
  s = s.replace(/^\(([^()]*)\)$/, "$1").replace(/^\(([^()]+)\)\s+/, "$1 ");
  if (/\bfor vi$/i.test(s)) s = s.replace(/\bfor vi$/i, "for VI Candidates");
  for (const [re, to] of SHORT) if (re.test(s)) { s = s.replace(re, to); break; }
  { // course codes ("BCS-011", "MAHI-506") keep their capitals
    const keep: string[] = [];
    s = s.replace(/\b(?!(?:PAPER|PART|SET|UNIT|CLASS|SEM|SECTION|GROUP|TERM|SHIFT)\b)[A-Z]{2,8}(?:\s?-\s?|\()?\d{1,5}(?:[A-Z]\d?)?\)?(?=[\s,.;:/)_]|$)/g, (x) => { keep.push(x); return `\u0000${keep.length - 1}\u0000`; });
    s = tidyCodes(titleCase(s).replace(/\u0000(\d+)\u0000/g, (_x, i: string) => keep[Number(i)]));
  }
  const a = ALIAS_N.get(norm(s)) || ALIAS_N.get(norm(s.replace(/\s+for vi$/i, ""))); if (a) s = a;
  if (vi && !/\bVI\b/.test(s)) s = s ? `${s} for VI Candidates` : "";
  if (set) { const series = SERIES[s.toLowerCase().replace(/ for vi candidates$/, "")]; if (series && set.split("/").length === 2) set = `${series}/${set}`; }
  if (s) s = s.charAt(0).toUpperCase() + s.slice(1);
  return { name: s, ...(set ? { set } : {}), ...(code ? { code } : {}) };
}

/** Same subject? ("Maths Basic" = "Mathematics Basic", "HINDI (Elective)" = "Hindi Elective") */
export const subjectKey = (name: string) => norm(parseSubjectName(name).name);
/** The tidy name only (older callers). */
export const cleanSubjectName = (raw: string) => parseSubjectName(raw).name;

/** Put a set picked out of a subject name into the session label, unless the label already names one. */
export const withSet = (variant: string, set?: string) => (set && !/\bset\b/i.test(variant) ? `${variant} · Set ${set}` : variant);
