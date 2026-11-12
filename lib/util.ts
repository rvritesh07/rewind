export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const uniq = <T,>(a: T[]) => [...new Set(a)];
export const fmtSize = (b: number | null) => (b ? (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`) : "");
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// "GATE" + program "GATE" → just "GATE" (no "GATE GATE …")
export const paperTitle = (p: { body: string; body_short: string; body_kind?: string; category_id?: string; program: string; subject: string; year: number }) => `${bodyProgram(bodyLabel("en", p), p.program, " ")} ${p.subject} ${p.year}`;
// Universities by their full name ("Kolhan University", not "KU"); boards and exams keep the short one students know (CBSE, NEET).
export const bodyLabel = (lang: string, x: { body: string; body_short: string; body_hi?: string | null; category_id?: string; body_kind?: string }) =>
  lang === "hi" && x.body_hi ? x.body_hi : x.body_kind === "university" || x.category_id === "universities" ? x.body : x.body_short;
// Pick the Hindi name when the language is Hindi and one exists.
export const loc = (lang: string, en: string, hi?: string | null) => (lang === "hi" && hi ? hi : en);

// "GATE" + "GATE" → "GATE"; "CBSE" + "Class 12" → "CBSE<sep>Class 12".
export function bodyProgram(body: string, program: string, sep = " · ") {
  const n = (s: string) => (s || "").toLowerCase().replace(/[^a-z0-9ऀ-ॿ]/g, "");
  return !program || n(body) === n(program) ? body : !body ? program : `${body}${sep}${program}`;
}

// A paper's language as a short tag. English is the usual case and gets no tag; any other language does, so an English
// and a Hindi copy of the same paper (JEE Advanced 2019 onward) never look like the same paper listed twice.
const LANG_HI: Record<string, string> = { English: "अंग्रेज़ी", Hindi: "हिंदी", Bengali: "बांग्ला", Urdu: "उर्दू" };
export function langTag(lang: string, language: string | null | undefined): string | null {
  if (!language || language === "English") return null;
  return lang === "hi" ? language.split(/\s*\+\s*/).map((x) => LANG_HI[x] || x).join(" + ") : language;
}
