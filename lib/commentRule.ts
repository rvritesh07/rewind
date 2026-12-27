// What a comment on an article may be (lib/comments). No links or contact details: links are what spam is made of, and many
// readers are under 18, so nobody's number or email gets posted here.
export type Comment = { id: string; parent: string | null; name: string; photo: string | null; author: boolean; mine: boolean; held: boolean; body: string; at: string };
export const COMMENT_MAX = 1000;
export function cleanComment(v: unknown): { body: string } | { error: string } {
  const body = String(v ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (body.length < 2) return { error: "Write something first." };
  if (body.length > COMMENT_MAX) return { error: `Keep it under ${COMMENT_MAX} characters.` };
  if (/https?:|www\.|\b[a-z0-9-]+\.(com|net|org|xyz|app|site|online|info|link)\b|\.(in|co|me|io|ly|gg)\//i.test(body)) return { error: "Links can't be posted here. Write the name of the site instead." };
  if (/[\w.+-]+@[\w-]+\.\w|(?<!\d)[6-9]\d{4}[ -]?\d{5}(?!\d)/.test(body)) return { error: "Please don't post phone numbers or email addresses here." };
  return { body };
}
/** "Rahul K.": a student's first name and one letter, as on the leaderboard. */
export const shownName = (n: string | null) => { const w = String(n || "").trim().split(/\s+/).filter(Boolean); return w.length ? `${w[0][0].toUpperCase()}${w[0].slice(1).toLowerCase()}${w[1] ? ` ${w[1][0].toUpperCase()}.` : ""}` : "Rewind student"; };
