"use client";
// Revi's answers, typeset: light Markdown (bold, lists, tables, a heading line), maths written in LaTeX ($…$, $$…$$)
// and diagrams written as mermaid (a cycle, a flow, a classification tree).
// Built as React elements — the text is never inserted as HTML; only KaTeX's and mermaid's own output is.
import katex from "katex";
import "katex/dist/katex.min.css";
import { Fragment, useEffect, useId, useState, type ReactNode } from "react";

// "mathml" while an answer key is being exported: the browser draws MathML itself, no stylesheet or fonts needed
export const mathOut: { v: "html" | "mathml" } = { v: "html" };
const tex = (s: string, display: boolean) => {
  try { return katex.renderToString(s, { displayMode: display, throwOnError: false, strict: "ignore", trust: false, output: mathOut.v }); }
  catch { return null; }
};
function Math_({ s, display }: { s: string; display?: boolean }) {
  const h = tex(s.trim(), !!display);
  if (h === null) return <code>{s}</code>;
  return display ? <div className="md-math" dangerouslySetInnerHTML={{ __html: h }} /> : <span className="md-im" dangerouslySetInnerHTML={{ __html: h }} />;
}

/** Bold, italics, code and inline maths inside one line of text. */
export function Inline({ text }: { text: string }) {
  const out: ReactNode[] = []; let buf = ""; let k = 0; const s = text;
  const flush = () => { if (buf) { out.push(buf); buf = ""; } };
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i);
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^\$\$([^$]+?)\$\$/)) || (m = rest.match(/^\\\[([\s\S]+?)\\\]/))) { flush(); out.push(<Math_ key={k++} s={m[1]} display />); i += m[0].length; continue; }
    if ((m = rest.match(/^\\\(([\s\S]+?)\\\)/)) || (m = rest.match(/^\$(?=\S)([^$\n]*?[^\s$\\])\$(?!\d)/)) || (m = rest.match(/^\$(\S)\$/))) { flush(); out.push(<Math_ key={k++} s={m[1]} />); i += m[0].length; continue; }
    if ((m = rest.match(/^\*\*(?=\S)([\s\S]+?)\*\*/)) || (m = rest.match(/^__(?=\S)([\s\S]+?)__/))) { flush(); out.push(<strong key={k++}><Inline text={m[1]} /></strong>); i += m[0].length; continue; }
    if ((m = rest.match(/^\*(?=[^\s*])([^*\n]+?)\*/)) || (/[\s(]$|^$/.test(s.slice(Math.max(0, i - 1), i)) && (m = rest.match(/^_(?=\S)([^_\n]+?)_(?![a-z0-9])/i)))) { flush(); out.push(<em key={k++}><Inline text={m[1]} /></em>); i += m[0].length; continue; }
    if ((m = rest.match(/^`([^`\n]+)`/))) { flush(); out.push(<code key={k++}>{m[1]}</code>); i += m[0].length; continue; }
    buf += s[i]; i++;
  }
  flush();
  return <>{out}</>;
}

type Block =
  | { t: "p"; lines: string[] } | { t: "h"; text: string } | { t: "math"; s: string } | { t: "hr" }
  | { t: "list"; ordered: boolean; start: number; items: { text: string[]; sub: Block[] }[] } | { t: "table"; head: string[]; rows: string[][] } | { t: "quote"; lines: string[] }
  | { t: "code"; lang: string; code: string; done: boolean };

const LI = /^(\s*)([-*•]|\d{1,3}[.)])\s+(.*)$/;
const FENCE = "`".repeat(3);
const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

function parse(src: string): Block[] {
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
    const h = tr.match(/^#{1,6}\s+(.*)$/); if (h) { out.push({ t: "h", text: h[1].replace(/\s*#+$/, "") }); i++; continue; }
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

/** A diagram Revi drew (```mermaid). The library is large, so it is fetched only once an answer actually has one, and
 *  only after the block is complete — half a diagram does not parse. Mermaid's "strict" mode cleans its own output. */
function Diagram({ code }: { code: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ""); const [svg, setSvg] = useState(""); const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      const mermaid = (await import("mermaid")).default;
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "neutral", fontFamily: "inherit" });
      const r = await mermaid.render(`rv${id}`, code);
      if (live) setSvg(r.svg);
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [code, id]);
  if (failed) return <pre className="md-code"><code>{code}</code></pre>; // a diagram it couldn't draw is still readable as text
  if (!svg) return <div className="md-dia md-dia-wait" aria-hidden="true" />;
  return <div className="md-dia" role="img" dangerouslySetInnerHTML={{ __html: svg }} />;
}

const Lines = ({ lines }: { lines: string[] }) => <>{lines.map((x, k) => <Fragment key={k}>{k > 0 && <br />}<Inline text={x} /></Fragment>)}</>;
function Blocks({ blocks, step }: { blocks: Block[]; step?: { n: number } }) {
  const st = (el: ReactNode, k: number) => { if (!step) return el; const i = step.n++; return <div key={k} className="md-in" style={{ "--i": i } as React.CSSProperties}>{el}</div>; };
  return <>{blocks.map((b, k) => {
    switch (b.t) {
      case "p": return st(<p key={k}><Lines lines={b.lines} /></p>, k);
      case "h": return st(<h4 key={k} className="md-h"><Inline text={b.text} /></h4>, k);
      case "math": return st(<Math_ key={k} s={b.s} display />, k);
      case "hr": return st(<hr key={k} />, k);
      case "code": return st(b.lang === "mermaid"
        ? (b.done ? <Diagram key={k} code={b.code} /> : <div key={k} className="md-dia md-dia-wait" aria-hidden="true" />)
        : <pre key={k} className="md-code"><code>{b.code}</code></pre>, k);
      case "quote": return st(<blockquote key={k}><Lines lines={b.lines} /></blockquote>, k);
      case "table": return st(<div key={k} className="md-tbl"><table><thead><tr>{b.head.map((c, j) => <th key={j}><Inline text={c} /></th>)}</tr></thead>
        <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, x) => <td key={x}><Inline text={c} /></td>)}</tr>)}</tbody></table></div>, k);
      case "list": { const L = b.ordered ? "ol" : "ul"; return st(<L key={k} start={b.ordered && b.start !== 1 ? b.start : undefined}>{b.items.map((it, j) => <li key={j}><Lines lines={it.text} />{it.sub.length > 0 && <Blocks blocks={it.sub} />}</li>)}</L>, k); }
    }
  })}</>;
}

/** A piece of answer text. `reveal` fades its blocks in one after another (a freshly made answer). */
export default function Md({ text, reveal, from = 0 }: { text: string; reveal?: boolean; from?: number }) {
  return <div className="md"><Blocks blocks={parse(text)} step={reveal ? { n: from } : undefined} /></div>;
}
export const blockCount = (text: string) => parse(text).length;
