import "server-only";
import { d1One } from "./d1";
import { textQuestions } from "./rebuild/textLayer";

// A PDF-only paper's questions as plain text for its page: the PDF itself is drawn as pictures, so without this search
// engines see only the paper's title (26,000 pages were like that, and Google dropped the site on 27 Dec 2026). Revi's
// own list when it has read the paper, else the questions that read cleanly in the text our readers kept (paper_text).
// Two rows by key; null when there are none or the database can't answer.
export async function paperQuestions(id: string): Promise<{ n: string; text: string }[] | null> {
  try {
    const r = await d1One<{ questions: string | null; text: string | null }>(`SELECT (SELECT questions FROM ai_questions WHERE paper_id = ?1 AND model LIKE 'v3:%' AND questions != '[]') AS questions,
      (SELECT text FROM paper_text WHERE id = ?1) AS text`, [id]);
    const own = (JSON.parse(r?.questions || "[]") as { n?: string; text?: string }[]).filter((q) => q.text?.trim()).map((q) => ({ n: String(q.n || ""), text: q.text!.trim() }));
    const qs = own.length ? own : textQuestions(r?.text || "");
    return qs.length ? qs.slice(0, 80) : null;
  } catch { return null; }
}
