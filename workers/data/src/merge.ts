// Revi's question list, put together from a paper read page by page (or piece by piece). No database here: tested on its own.
type Row = Record<string, unknown>;
type Q = { options?: string[] };

/** Merge questions found in pieces/pages. A question split across two pages comes back as two parts: the number, its
 *  text and first options on one page, and a "cont" row (the rest of its options or text) at the top of the next; the
 *  two are joined. The same number seen twice (pieces overlap) keeps the fuller text and every option either one had. */
export function merge(lists: Row[][]) {
  const byN = new Map<string, Row>(); let last: string | null = null;
  const opts = (q: Row) => (Array.isArray(q.options) ? (q.options as unknown[]).map(String).filter((o) => o.trim()) : []);
  const join = (a: string[], b: string[]) => { const out = [...a]; for (const o of b) if (!out.some((x) => optKey(x) === optKey(o) && (optKey(x) || norm(x) === norm(o)))) out.push(o); return sortOpts(out); };
  for (const l of lists) for (const q of l || []) {
    if (!q || typeof q !== "object") continue;
    const text = typeof q.text === "string" ? q.text.trim() : ""; const n0 = String(q.n ?? "").trim();
    if (/^cont/i.test(n0) || (!n0 && !text && opts(q).length)) { // the end of the question before
      const prev = last ? byN.get(last) : null;
      if (prev) byN.set(last!, { ...prev, text: text && !String(prev.text).includes(text) ? `${prev.text} ${text}` : prev.text, options: join(opts(prev), opts(q)) });
      continue;
    }
    if (text.length <= 3) continue;
    const n = n0 || `#${byN.size + 1}`; const cur = byN.get(n);
    if (!cur) byN.set(n, { ...q, n });
    else byN.set(n, { ...(String(cur.text).length < text.length ? q : cur), n, options: join(opts(cur), opts(q)) });
    last = n;
  }
  return [...byN.values()];
}
// "(c) TCP", "c) TCP", "c. TCP" → "c": the option's own letter, so the same option read twice (or from two pages) is kept once
const optKey = (o: string) => (/^\s*(?:\(([a-h])\)|([a-h])[).])\s/i.exec(o)?.slice(1).find(Boolean) || "").toLowerCase();
const norm = (o: string) => o.toLowerCase().replace(/\s+/g, " ").trim();
const sortOpts = (o: string[]) => (o.every(optKey) ? [...o].sort((a, b) => optKey(a).localeCompare(optKey(b))) : o);
/** A list read before split questions were joined: an option list lettered a), b)… that stops before d). Read again. */
export const cutOptions = (qs: Q[]) => qs.some((q) => q.options && q.options.length >= 2 && q.options.length < 4 && q.options.every(optKey) && optKey(q.options[q.options.length - 1]) < "d");

