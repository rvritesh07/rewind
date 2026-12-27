import { Fragment, type ReactNode } from "react";
import { parse, type Block } from "@/components/revi/mdParse";
import { slug } from "@/lib/util";

// An article's text, written in light Markdown (## heading, lists, tables, **bold**, [link](https://…)), as real page
// headings and links. Built as React elements: the text is never inserted as HTML.
const TOKEN = /\[([^\]\n]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)|\*\*([^*\n]+)\*\*|\*([^*\s][^*\n]*)\*|`([^`\n]+)`/g;
export function Inline({ text }: { text: string }) {
  const out: ReactNode[] = []; let at = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    const own = m[2]?.startsWith("/") && !m[2].startsWith("//");
    out.push(m[1] ? <a key={m.index} href={m[2]} {...(own ? {} : { target: "_blank", rel: "noopener noreferrer" })}>{m[1]}</a>
      : m[3] ? <strong key={m.index}><Inline text={m[3]} /></strong> : m[4] ? <em key={m.index}>{m[4]}</em> : <code key={m.index}>{m[5]}</code>);
    at = m.index + m[0].length;
  }
  out.push(text.slice(at)); return <>{out}</>;
}
const Lines = ({ lines }: { lines: string[] }) => <>{lines.map((x, k) => <Fragment key={k}>{k > 0 && <br />}<Inline text={x} /></Fragment>)}</>;
function draw(b: Block, k: number): ReactNode {
  switch (b.t) {
    case "h": return <h2 key={k} id={slug(b.text)}><Inline text={b.text} /></h2>;
    case "p": return <p key={k}><Lines lines={b.lines} /></p>;
    case "hr": return <hr key={k} />;
    case "quote": return <blockquote key={k}><Lines lines={b.lines} /></blockquote>;
    case "code": return <pre key={k}><code>{b.code}</code></pre>;
    case "math": return <p key={k}>{b.s}</p>;
    case "table": return <div key={k} className="bl-tbl"><table><thead><tr>{b.head.map((c, j) => <th key={j} scope="col"><Inline text={c} /></th>)}</tr></thead>
      <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, x) => <td key={x}><Inline text={c} /></td>)}</tr>)}</tbody></table></div>;
    case "list": { const L = b.ordered ? "ol" : "ul"; return <L key={k} start={b.ordered && b.start !== 1 ? b.start : undefined}>{b.items.map((it, j) => <li key={j}><Lines lines={it.text} />{it.sub.map(draw)}</li>)}</L>; }
  }
}
export default function Article({ text }: { text: string }) { return <div className="bl-text">{parse(text).map(draw)}</div>; }
