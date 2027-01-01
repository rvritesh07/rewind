"use client";
// Revi's answers, typeset: light Markdown (bold, lists, tables, a heading line), maths written in LaTeX ($…$, $$…$$)
// and diagrams written as mermaid (a cycle, a flow, a classification tree).
// Built as React elements — the text is never inserted as HTML; only KaTeX's and mermaid's own output is.
import katex from "katex";
import "katex/dist/katex.min.css";
import { Fragment, useEffect, useId, useState, type ReactNode } from "react";
import { parse, type Block } from "./mdParse";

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
    // links only to Rewind's own pages ("/papers?q=…"): an answer can never send a student to another site
    if ((m = rest.match(/^\[([^\]\n]+)\]\((\/(?!\/)[^\s)\\]*)\)/))) { flush(); out.push(<a key={k++} href={m[2]}><Inline text={m[1]} /></a>); i += m[0].length; continue; }
    if ((m = rest.match(/^`([^`\n]+)`/))) { flush(); out.push(<code key={k++}>{m[1]}</code>); i += m[0].length; continue; }
    buf += s[i]; i++;
  }
  flush();
  return <>{out}</>;
}


// Every diagram already drawn in this tab, by its source. The answer key export (exportKey) renders the answer to
// plain HTML in one go, where no drawing can happen, so it picks the finished picture up from here instead.
// shortcut: an answer exported without ever being shown loses its diagram, which only an export straight from a saved
// answer could do; keep the whole answer in the export if that starts happening.
const drawn = new Map<string, string>();

/** A diagram Revi drew (```mermaid). The library is large, so it is fetched only once an answer actually has one, and
 *  only after the block is complete — half a diagram does not parse. Mermaid's "strict" mode cleans its own output. */
function Diagram({ code }: { code: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ""); const [svg, setSvg] = useState(() => drawn.get(code) || ""); const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (drawn.has(code)) { setSvg(drawn.get(code)!); return; }
    let live = true;
    (async () => {
      const mermaid = (await import("mermaid")).default;
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: document.documentElement.dataset.theme === "dark" ? "dark" : "neutral", fontFamily: "inherit" });
      const r = await mermaid.render(`rv${id}`, code);
      drawn.set(code, r.svg);
      if (live) setSvg(r.svg);
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [code, id]);
  if (failed) return <pre className="md-code"><code>{code}</code></pre>; // a diagram it couldn't draw is still readable as text
  if (!svg) return <div className="md-dia md-dia-wait" aria-hidden="true"><i /><i /><i /></div>;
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
        ? (b.done ? <Diagram key={k} code={b.code} /> : <div key={k} className="md-dia md-dia-wait" aria-hidden="true"><i /><i /><i /></div>)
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
