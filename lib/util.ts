export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const uniq = <T,>(a: T[]) => [...new Set(a)];
export const fmtSize = (b: number | null) => (b ? (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`) : "");
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// "GATE" + program "GATE" → just "GATE" (no "GATE GATE …")
export const paperTitle = (p: { body: string; body_short: string; body_kind?: string; category_id?: string; program: string; subject: string; year: number }) => `${bodyProgram(bodyLabel("en", p), p.program, " ")} ${p.subject} ${p.year}`;
// Universities by their full name ("Kolhan University", not "KU"); boards and exams keep the short one students know (CBSE, NEET).
export const bodyLabel = (lang: string, x: { body: string; body_short: string; body_hi?: string | null; category_id?: string; body_kind?: string }) =>
  lang === "hi" && x.body_hi ? x.body_hi : x.body_kind === "university" || x.category_id === "universities" ? x.body : x.body_short;
// The short name students search with (SKMU, DU, IGNOU). From the catalog when it has a real short name; otherwise the
// well-known one below. shortcut: fill these in the admin catalog (body short name) and this list can go.
const KNOWN_SHORT: Record<string, string> = {
  "University of Delhi": "DU", "Indira Gandhi National Open University": "IGNOU", "Bhakta Kavi Narsinh Mehta University": "BKNMU",
  "Birla Institute of Technology, Ranchi": "BIT Mesra", "Uttarakhand Open University": "UOU",
  "Smt. Nathibai Damodar Thackersey Women's University, Mumbai": "SNDT", "Tamil Nadu Open University, Chennai": "TNOU",
};
export const shortOf = (x: { body: string; body_short?: string | null }) => {
  const s = (x.body_short || "").trim();
  return s && s.toLowerCase() !== x.body.trim().toLowerCase() ? s : KNOWN_SHORT[x.body.trim()] || null;
};
/** "Sido Kanhu Murmu University (SKMU)" — the full name with the short one students type, for headings and text. */
export const fullAndShort = (x: { body: string; body_short?: string | null }) => { const s = shortOf(x); return s && !x.body.includes(s) ? `${x.body} (${s})` : x.body; };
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

// A papers search from its address (?category=&body=&program=&session=&subject=&year=&q=): the papers page and the
// finder's "is it just one paper?" check read it the same way.
type SP = { [k: string]: string | string[] | undefined };
const one1 = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const idOr = (v?: string) => (v && UUID.test(v) ? v : undefined);
export function parseFilters(sp: SP): import("./types").Filters {
  const y = Number(one1(sp.year));
  return { category: one1(sp.category)?.slice(0, 40), body: idOr(one1(sp.body)), program: idOr(one1(sp.program)), session: one1(sp.session)?.slice(0, 40), subject: idOr(one1(sp.subject)), year: y > 1989 && y < 2101 ? y : undefined, q: one1(sp.q)?.slice(0, 80) };
}

/** A class's short name for a quick link: "CBSE Class 12", or the class alone when it already starts with the board. */
// a short name as it is ("CBSE"), a long one as its initials (seals, and the popular links under the search) ("Indira Gandhi National Open University" → "IGNOU")
export const seal = (name: string, max = 6) => (name.length <= max ? name : name.split(/[\s,]+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("").slice(0, 5) || name.slice(0, 5));

export const classLabel = (board: string, cls: string) => (cls.toLowerCase().startsWith(board.toLowerCase()) ? cls : `${board} ${cls}`);

/** Link to a stored paper PDF (all on R2: a signed link via our API). */
export const fileUrl = (path: string) => `/api/file?p=${encodeURIComponent(path)}`;
