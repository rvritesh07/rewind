// What the student typed on the upload form against what the paper itself prints. Anything the paper doesn't print
// (many universities leave out the year or semester) is not a clash: the student's answer fills it in.
import { norm, similarity } from "@/lib/rebuild/identify";
import { sameSubject } from "@/lib/review/decide";

/** Starts the Inbox reason of a clash; the AI reviewer (scripts/ai-review.ts) leaves these to a person. */
export const CLASH = "Student details do not match the paper: ";

type Side = { body?: string | null; bodyId?: string | null; year?: number | null; course?: string | null; subject?: string | null };

const squash = (s: string) => norm(s).replace(/\b(\w)\s(?=\w\b)/g, "$1").replace(/\s/g, ""); // "B Sc" / "B.Sc." → "bsc"
const initials = (s: string) => norm(s).split(" ").filter((w) => !/^(of|in|and|the|for|with|on)$/.test(w)).map((w) => w[0]).join("");
/** Loosely the same name: spelling, dots, extra words, or one is the short form of the other ("BCA" / "Bachelor of Computer Applications"). */
export function close(a: string, b: string) {
  const x = squash(a), y = squash(b); if (!x || !y) return true;
  if (x === y || x.includes(y) || y.includes(x) || similarity(a, b) >= 0.6) return true;
  const [s, l] = x.length <= y.length ? [x, b] : [y, a], i = initials(l);
  return s.length >= 2 && i.length >= 2 && (s.startsWith(i) || i.startsWith(s));
}

/** The clashes, worded for the admin Inbox; empty when the student and the paper agree (or the paper is silent). */
export function crossCheck(student: Side, paper: Side): string[] {
  const out: string[] = [];
  const say = (what: string, s: unknown, p: unknown) => out.push(`${what}: student said “${s}”, paper says “${p}”`);
  if (student.year && paper.year && student.year !== paper.year) say("year", student.year, paper.year);
  if (student.bodyId && paper.bodyId ? student.bodyId !== paper.bodyId : student.body && paper.body && !close(student.body, paper.body)) say("university / board", student.body, paper.body);
  if (student.course && paper.course && !close(student.course, paper.course)) say("course", student.course, paper.course);
  if (student.subject && paper.subject && !sameSubject(student.subject, paper.subject) && !close(student.subject, paper.subject)) say("subject", student.subject, paper.subject);
  return out;
}
