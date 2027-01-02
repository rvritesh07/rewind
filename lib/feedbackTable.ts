// Students' feedback: 👍/👎 on a downloaded paper, and 1–5 stars for Rewind (app/api/feedback). Also cleared with an account (lib/accounts).
// k: the student's own key for a rating, so the reason and words added a moment later join the same row.
// pub: 1 = the student agreed to show their words, 2 = the owner put them on the home page. done: looked at in the admin.
export const FEEDBACK_TABLE = "CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, paper_id TEXT, score INTEGER NOT NULL, reason TEXT, note TEXT, user_id TEXT, at TEXT NOT NULL)";
export const FEEDBACK_LATER = ["ALTER TABLE feedback ADD COLUMN k TEXT", "ALTER TABLE feedback ADD COLUMN pub INTEGER", "ALTER TABLE feedback ADD COLUMN done INTEGER",
  "CREATE INDEX IF NOT EXISTS feedback_at ON feedback (kind, at)", "CREATE UNIQUE INDEX IF NOT EXISTS feedback_k ON feedback (k)"];

export const PAPER_WHY = { wrong: "Wrong paper", blurry: "Blurry or unreadable", missing: "Pages missing", other: "Something else" } as const;
export const STAR_GOOD = { fast: "Found my paper fast", clear: "Clear papers", easy: "Easy to use", free: "It's free" } as const;
export const STAR_BAD = { nopaper: "Paper not found", unclear: "Papers unclear", slow: "Slow or not loading", hard: "Hard to use", limit: "Daily limit", other: "Something else" } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type Clean = { kind: "paper" | "star"; paper: string | null; score: number; reason: string | null; note: string | null; k: string | null; pub: 1 | null };
/** What a browser sent, checked. null = not feedback. */
export function cleanFeedback(b: { kind?: unknown; paper?: unknown; score?: unknown; reason?: unknown; note?: unknown; k?: unknown; show?: unknown }): Clean | null {
  const score = b.score, note = (typeof b.note === "string" ? b.note.trim().slice(0, 600) : "") || null;
  // every reason picked, in the list's own order: "fast,free"
  const some = (o: object) => { const r = Array.isArray(b.reason) ? b.reason : [b.reason]; return Object.keys(o).filter((k) => r.includes(k)).join() || null; };
  if (b.kind === "paper" && UUID.test(String(b.paper)) && (score === 1 || score === -1)) return { kind: "paper", paper: String(b.paper), score, reason: score < 0 ? some(PAPER_WHY) : null, note, k: null, pub: null };
  if (b.kind === "star" && UUID.test(String(b.k)) && typeof score === "number" && [1, 2, 3, 4, 5].includes(score)) return { kind: "star", paper: null, score, reason: some(score > 3 ? STAR_GOOD : STAR_BAD), note, k: String(b.k), pub: note && b.show === true ? 1 : null };
  return null;
}
