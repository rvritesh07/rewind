// Revi's question list, put together from a paper read page by page (or piece by piece). No database here: tested on its own.
type Row = Record<string, unknown>;
type Q = { options?: string[] };

/** Merge questions found in pieces/pages. A question split across two pages comes back as two parts: the number, its
 *  text and first options on one page, and a "cont" row (the rest of its options or text) at the top of the next; the
 *  two are joined. The same number seen twice (pieces overlap) keeps the fuller text and every option either one had. */
export function merge(lists: Row[][]) {
  const out: Row[] = []; let last: Row | null = null;
  const opts = (q: Row) => (Array.isArray(q.options) ? (q.options as unknown[]).map(String).filter((o) => o.trim()) : []);
  const join = (a: string[], b: string[]) => { const out = [...a]; for (const o of b) if (!out.some((x) => optKey(x) === optKey(o) && (optKey(x) || norm(x) === norm(o)))) out.push(o); return sortOpts(out); };
  // the same question read twice (overlapping text pieces): same section and number, and one text starts like the other.
  // Section A's 1 and Section B's 1 are different questions and both stay.
  const same = (a: Row, b: Row) => {
    const x = norm(String(a.text)).slice(0, 40), y = norm(String(b.text)).slice(0, 40), k = Math.min(x.length, y.length, 24);
    return String(a.n) === String(b.n) && String(a.section || "") === String(b.section || "") && k > 0 && x.slice(0, k) === y.slice(0, k);
  };
  for (const l of lists) for (const q of l || []) {
    if (!q || typeof q !== "object") continue;
    const text = typeof q.text === "string" ? q.text.trim() : ""; let n0 = String(q.n ?? "").trim();
    // a "cont" that is really the next sub-question ("(d) Port address is also known as") is read as that sub-question
    const asSub = /^cont/i.test(n0) ? /^\s*\(([a-z])\)\s+\S/i.exec(text) : null;
    if (asSub && /^\d+\s*\(?[a-z]\)?$/i.test(String(last?.n ?? ""))) n0 = asSub[1];
    if (/^cont/i.test(n0) || (!n0 && !text && opts(q).length)) { // the end of the question before
      if (last) Object.assign(last, { text: text && !String(last.text).includes(text) ? `${last.text} ${text}` : last.text, options: join(opts(last), opts(q)) });
      continue;
    }
    if (text.length <= 3) continue;
    // "b" right after "1(a)": the sub-question's main number was on an earlier page → "1(b)"
    const parent = /^(\d+)\s*\(?[a-z]\)?$/i.exec(String(last?.n ?? ""))?.[1]; const lone = /^\(?([a-z])\)?$/i.exec(n0)?.[1];
    const sub = !!(parent && lone);
    const row: Row = { ...q, n: sub ? `${parent}(${lone!.toLowerCase()})` : n0 || `#${out.length + 1}`, text: sub ? text.replace(/^\(?[a-z]\)\s*/i, "") : text,
      // a sub-question stays in its main question's section; a page that doesn't repeat its heading keeps the one before
      ...((sub || !q.section) && last?.section ? { section: last.section } : {}) };
    const twin = out.find((x) => same(x, row));
    if (twin) { Object.assign(twin, { ...(String(twin.text).length < text.length ? { text } : {}), options: join(opts(twin), opts(row)) }); last = twin; continue; }
    out.push(row); last = row;
  }
  return out;
}
// "(c) TCP", "c) TCP", "c. TCP" → "c": the option's own letter, so the same option read twice (or from two pages) is kept once
const optKey = (o: string) => (/^\s*(?:\(([a-h])\)|([a-h])[).])\s/i.exec(o)?.slice(1).find(Boolean) || "").toLowerCase();
// "(iii) ARP", "c) ARP": the label the paper printed (letter or roman numeral), or "" when there is none
export const ownLabel = (o: string) => (/^\s*\(?((?:viii|vii|vi|iv|v|ix|x|iii|ii|i)|[a-h])\)?[).]?\s/i.exec(o)?.[1] || "").toLowerCase();
const norm = (o: string) => o.toLowerCase().replace(/\s+/g, " ").trim();
const sortOpts = (o: string[]) => (o.every(optKey) ? [...o].sort((a, b) => optKey(a).localeCompare(optKey(b))) : o);
/** A list read before split questions were joined: an option list lettered a), b)… that stops before d). Read again. */
export const cutOptions = (qs: Q[]) => qs.some((q) => q.options && q.options.length >= 2 && q.options.length < 4 && q.options.every(optKey) && optKey(q.options[q.options.length - 1]) < "d");

/** A saved list that starts after the first question (iv, 4, c…): a page of the paper was lost while reading. Read again. */
const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
export const startsLate = (qs: { n: string }[]) => {
  const n = (qs[0]?.n || "").replace(/^Q\.?\s*/i, "").replace(/[().\s]/g, "").toLowerCase();
  const v = /^\d+$/.test(n) ? Number(n) : ROMAN[n] ?? (/^[a-h]$/.test(n) ? n.charCodeAt(0) - 96 : 1);
  return v > 2;
};
/** A saved list where several multiple-choice sub-questions were run together into one: more than 6 options, or the
 *  paper's own option labels repeating ((i)…(iv), then (i) again). Read again. */
export const clustered = (qs: { options?: string[] }[]) => qs.some((q) => {
  const o = q.options || []; if (o.length > 6) return true;
  const ls = o.map(ownLabel).filter(Boolean); return new Set(ls).size < ls.length;
});
