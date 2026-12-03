// Students' feedback on papers and the "would you recommend" answers (app/api/feedback); also cleared with an account (lib/accounts).
export const FEEDBACK_TABLE = "CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, paper_id TEXT, score INTEGER NOT NULL, reason TEXT, note TEXT, user_id TEXT, at TEXT NOT NULL)";
