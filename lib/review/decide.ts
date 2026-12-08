// The AI reviewer's rule book (scripts/ai-review.ts): given what the crawler or upload already guessed and what the AI
// read on the paper itself, decide what happens to one Inbox item. Pure, so it is tested on its own (tests/decide.test.ts).
// It publishes only when the paper says the same as the guess (or fills a gap the guess left); any disagreement stays
// with a person.
import { cleanSubjectName, subjectKey } from "../subjectName";

export type Opt = { id: string; name: string };
/** What the AI read on the paper (lib/review/place). */
export type AiRead = { isQuestionPaper: boolean; hasAnswers: boolean; year: number | null; programId: string | null; subject: string | null; code?: string | null; confidence: number; note: string };
/** What the crawler / upload already worked out (crawl_items.suggested). */
export type Known = { program_id?: string | null; subject_id?: string | null; subject_name?: string | null; year?: number | null };
/** A paper already on the site that this one looked like (the crawler's "looks like /paper/…" note). */
export type Like = { id: string; subject: string; year: number };
export type Decision =
  | { action: "publish"; program_id: string; subject_id: string | null; subject_name: string; year: number; why: string }
  | { action: "reject" | "skip" | "keep"; why: string };

export const MIN_CONFIDENCE = 0.75;

/** Common degree courses the AI may pick for a university that doesn't list them yet (a new university starts with none,
 *  so its papers used to wait for a person). Offered as "new:<name>"; scripts/ai-review.ts adds the course when it files. */
export const STANDARD_COURSES = ["B.A.", "B.Sc", "B.Com", "BBA", "BCA", "B.Tech", "B.E.", "B.Ed", "B.Pharm", "LLB", "MBBS",
  "M.A.", "M.Sc", "M.Com", "MBA", "MCA", "M.Tech", "M.Ed", "M.Pharm", "LLM"];
const courseKey = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
export function withStandard(programs: Opt[]): Opt[] {
  const have = new Set(programs.map((p) => courseKey(p.name)));
  return [...programs, ...STANDARD_COURSES.filter((n) => !have.has(courseKey(n))).map((n) => ({ id: `new:${n}`, name: `${n} (not listed yet)` }))];
}
/** "3680-BSc-Anatomy …", "6611-BBA–Business Accounting": the paper code and course a university puts in front of its file names. */
const stripCode = (s: string) => s.replace(/^\s*\d{3,6}\s*[-–]\s*(?:[A-Za-z.]{2,6}\s*[-–]\s*)?/, "").trim() || s;

/** A paper code on its own ("BPAE-144", "MMPC 19", "CC-5"): what some boards (IGNOU) name their papers by. */
const codeKey = (s: string | null | undefined) => { const m = (s || "").trim().match(/^([A-Za-z]{2,6})\s*[-–]?\s*0*(\d{1,4})([A-Za-z]?)$/); return m ? `${m[1]}${m[2]}${m[3]}`.toUpperCase() : null; };
/** Same subject, allowing for spelling and extra words ("Maths" / "Mathematics", "Hindi" / "Hindi (Elective)"). */
export function sameSubject(a: string, b: string) {
  const x = subjectKey(a), y = subjectKey(b);
  if (!x || !y) return false;
  return x === y || (Math.min(x.length, y.length) >= 5 && (x.includes(y) || y.includes(x)));
}

export function decide(k: Known, ai: AiRead, ctx: { subjectsOf: (programId: string) => Opt[]; canCreateSubject: boolean; like?: Like | null; nowYear: number }): Decision {
  const note = ai.note ? ` (${ai.note})` : "";
  const sure = ai.confidence >= MIN_CONFIDENCE;
  if (!ai.isQuestionPaper) return sure ? { action: "reject", why: `not a question paper${note}` } : { action: "keep", why: `may not be a question paper${note}` };
  if (ai.hasAnswers) return sure ? { action: "reject", why: `has answers or solutions${note}` } : { action: "keep", why: `may contain answers${note}` };
  if (!sure) return { action: "keep", why: `AI unsure${note}` };

  // year: the printed one. The link's guess must agree, except one year apart (a session "2025" for an exam held in 2026)
  // when the AI is very sure of what is printed.
  if (k.year && ai.year && k.year !== ai.year && !(Math.abs(k.year - ai.year) === 1 && ai.confidence >= 0.9)) return { action: "keep", why: `year: the link says ${k.year}, the paper says ${ai.year}` };
  const year = ai.year || k.year || null;
  if (!year || year < 1990 || year > ctx.nowYear) return { action: "keep", why: year ? `year ${year} looks wrong` : "no year printed on the paper" };

  // course: one of the board's own courses
  if (k.program_id && ai.programId && k.program_id !== ai.programId) return { action: "keep", why: "course: the link and the paper point to different courses" };
  const program_id = ai.programId || k.program_id || null;
  if (!program_id) return { action: "keep", why: "no course fits, not even a standard one" };

  // subject: the guess and the paper must name the same one
  const subjects = ctx.subjectsOf(program_id);
  const guessed = k.subject_id ? subjects.find((s) => s.id === k.subject_id)?.name || null : k.subject_name ? stripCode(k.subject_name) : null;
  const read = ai.subject?.trim() || null;
  // the link names the paper only by its code: the code printed on the paper settles it (the printed title is then the name)
  const byCode = !!codeKey(guessed) && codeKey(guessed) === codeKey(ai.code);
  if (guessed && read && !byCode && !sameSubject(guessed, read)) return { action: "keep", why: `subject: the link says "${guessed}", the paper says "${read}"` };
  // by code: "BPAE-144 Social Policies and Administration", the way these papers are named on the site
  const name = byCode && read ? `${guessed} ${cleanSubjectName(read) || read}` : cleanSubjectName(guessed || read || "") || guessed || read || "";
  if (!name) return { action: "keep", why: "no subject printed on the paper" };
  const hit = (k.subject_id && subjects.find((s) => s.id === k.subject_id)) || subjects.find((s) => subjectKey(s.name) === subjectKey(name))
    || (byCode ? subjects.find((s) => codeKey(s.name.split(/\s+/)[0]) === codeKey(guessed)) : null) || null;
  if (!hit && !ctx.canCreateSubject) return { action: "keep", why: `new subject "${name}" (this source doesn't add subjects by itself)` };

  // looked like a paper already on the site: the same subject and year is the same paper; anything else is a different one
  if (ctx.like && ctx.like.year === year && sameSubject(ctx.like.subject, hit?.name || name)) return { action: "skip", why: `same paper as /paper/${ctx.like.id}` };

  return { action: "publish", program_id, subject_id: hit?.id || null, subject_name: hit?.name || name, year, why: ai.note || "checked by AI" };
}
