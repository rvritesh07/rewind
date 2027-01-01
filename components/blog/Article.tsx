import { Fragment, type ReactNode } from "react";
import { parse, type Block } from "@/components/revi/mdParse";
import { media, pictureUrl, pieces, type Piece } from "@/lib/blogText";
import { slug } from "@/lib/util";

// An article's text, written in light Markdown (## heading, lists, tables, **bold**, [link](https://…), a picture or a
// YouTube address on its own line), as real page headings and links. Built as React elements: the text is never inserted as HTML.
const draw1 = (p: Piece, k: number): ReactNode => {
  if (typeof p === "string") return p;
  if (p.t === "code") return <code key={k}>{p.text}</code>;
  const kids = p.kids.map(draw1); if (p.t !== "a") return p.t === "strong" ? <strong key={k}>{kids}</strong> : <em key={k}>{kids}</em>;
  const own = p.href.startsWith("/") && !p.href.startsWith("//");
  return <a key={k} href={p.href} {...(own ? {} : { target: "_blank", rel: "noopener noreferrer" })}>{kids}</a>;
};
export const Inline = ({ text }: { text: string }) => <>{pieces(text.replace(/^\u2060/, "")).map(draw1)}</>;
/** a heading's words without its marks, for its address and the contents list */
export const bare = (text: string): string => { const f = (p: Piece): string => (typeof p === "string" ? p : p.t === "code" ? p.text : p.kids.map(f).join("")); return pieces(text).map(f).join(""); };
const Lines = ({ lines }: { lines: string[] }) => <>{lines.map((x, k) => <Fragment key={k}>{k > 0 && <br />}<Inline text={x} /></Fragment>)}</>;
function draw(b: Block, k: number): ReactNode {
  const m = media(b);
  if (m?.t === "pic") return <figure key={k}><a href={pictureUrl(m.src)} target="_blank" rel="noopener"><img src={pictureUrl(m.src)} alt={m.alt} loading="lazy" /></a>{m.caption && <figcaption>{m.caption}</figcaption>}</figure>;
  if (m) return <div key={k} className="bl-video"><iframe src={`https://www.youtube-nocookie.com/embed/${m.id}`} title="YouTube video" loading="lazy" allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen /></div>;
  switch (b.t) {
    case "h": { const H = (b.level || 2) > 2 ? "h3" : "h2"; return <H key={k} id={slug(bare(b.text))}><Inline text={b.text} /></H>; }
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
/** The article's main headings, for "On this page". */
export const headings = (text: string) => parse(text).flatMap((b) => (b.t === "h" && (b.level || 2) === 2 ? [bare(b.text)] : []));
