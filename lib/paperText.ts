import "server-only";
import { d1One } from "./d1";

// The questions Revi already read from a PDF-only paper (stored once per paper), as plain text for the paper page:
// the PDF itself is drawn as pictures, so without this search engines see only the paper's title. One read by the
// table's key; null when Revi hasn't read the paper yet or the database can't answer.
export async function paperQuestions(id: string): Promise<{ n: string; text: string }[] | null> {
  try {
    const r = await d1One<{ questions: string }>("SELECT questions FROM ai_questions WHERE paper_id = ? AND model LIKE 'v3:%' AND questions != '[]'", [id]);
    if (!r) return null;
    const qs = (JSON.parse(r.questions) as { n?: string; text?: string }[]).filter((q) => q.text?.trim()).map((q) => ({ n: String(q.n || ""), text: q.text!.trim() }));
    return qs.length ? qs.slice(0, 80) : null;
  } catch { return null; }
}
