// The shape of one of Revi's answers: light Markdown (bold, lists, tables, a heading line), maths as LaTeX and
// fenced blocks (mermaid for a diagram). Kept apart from the typesetting (Md.tsx) so it can be tested on its own.
export type Block =
  | { t: "p"; lines: string[] } | { t: "h"; text: string; level?: number } | { t: "math"; s: string } | { t: "hr" }
  | { t: "list"; ordered: boolean; start: number; items: { text: string[]; sub: Block[] }[] } | { t: "table"; head: string[]; rows: string[][] } | { t: "quote"; lines: string[] }
  | { t: "code"; lang: string; code: string; done: boolean };

const LI = /^(\s*)([-*•]|\d{1,3}[.)])\s+(.*)$/;
const FENCE = "`".repeat(3);
const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim());

export function parse(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n"); const out: Block[] = [];
  let i = 0;
  const listAt = (indent: number): Block => {
    const first = lines[i].match(LI)!; const ordered = /\d/.test(first[2]);
    const b: Block & { t: "list" } = { t: "list", ordered, start: ordered ? parseInt(first[2]) || 1 : 1, items: [] };
    while (i < lines.length) {
      const m = lines[i].match(LI);
      if (!m) {
        // a continuation line of the last item (indented, or plain text directly under it)
        if (lines[i].trim() && b.items.length && /^\s+/.test(lines[i])) { b.items[b.items.length - 1].text.push(lines[i].trim()); i++; continue; }
        break;
      }
      const ind = m[1].replace(/\t/g, "  ").length;
      if (ind < indent) break;
      if (ind > indent && b.items.length) { b.items[b.items.length - 1].sub.push(listAt(ind)); continue; }
      if (/\d/.test(m[2]) !== ordered && ind === indent && b.items.length) break;
      b.items.push({ text: [m[3]], sub: [] }); i++;
    }
    return b;
  };
  while (i < lines.length) {
    const l = lines[i]; const tr = l.trim();
    if (!tr) { i++; continue; }
    if (tr.startsWith("$$") || tr.startsWith("\\[")) {
      const close = tr.startsWith("$$") ? "$$" : "\\]"; const end = tr.indexOf(close, 2);
      if (end < 0) { // runs over several lines
        const body: string[] = [tr.slice(2)]; i++;
        while (i < lines.length && !lines[i].includes(close)) body.push(lines[i++]);
        if (i < lines.length) { body.push(lines[i].slice(0, lines[i].indexOf(close))); i++; }
        out.push({ t: "math", s: body.join("\n") }); continue;
      }
      if (end + close.length === tr.length) { out.push({ t: "math", s: tr.slice(2, end) }); i++; continue; }
    }
    if (tr.startsWith(FENCE)) { // a fenced block; while an answer is still being written the closing fence may not be there yet
      const lang = tr.slice(FENCE.length).trim().toLowerCase(); const body: string[] = []; i++;
      while (i < lines.length && !lines[i].trim().startsWith(FENCE)) body.push(lines[i++]);
      const done = i < lines.length; if (done) i++;
      out.push({ t: "code", lang, code: body.join("\n").trim(), done }); continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(tr)) { out.push({ t: "hr" }); i++; continue; }
    const h = tr.match(/^(#{1,6})\s+(.*)$/); if (h) { out.push({ t: "h", text: h[2].replace(/\s*#+$/, ""), level: h[1].length }); i++; continue; }
    if (tr.startsWith("|") && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const head = cells(tr); i += 2; const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      out.push({ t: "table", head, rows }); continue;
    }
    if (LI.test(l)) { out.push(listAt(l.match(LI)![1].length)); continue; }
    if (tr.startsWith(">")) { const q: string[] = []; while (i < lines.length && lines[i].trim().startsWith(">")) q.push(lines[i++].trim().replace(/^>\s?/, "")); out.push({ t: "quote", lines: q }); continue; }
    const p: string[] = [lines[i++].trim()];
    while (i < lines.length && lines[i].trim() && !LI.test(lines[i]) && !/^(#{1,6}\s|\$\$|\\\[|\||>|```|-{3,}$)/.test(lines[i].trim())) p.push(lines[i++].trim());
    // a whole-line bold label ("**(a) Define a function**") reads as a small heading
    if (/^\*\*[^*]+\*\*:?$/.test(p[0]) && p[0].length < 120) { out.push({ t: "h", text: p.shift()!.replace(/^\*\*|\*\*:?$/g, "") }); }
    if (p.length) out.push({ t: "p", lines: p });
  }
  return out;
}
