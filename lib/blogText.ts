import { parse, type Block } from "@/components/revi/mdParse";

// An article's text (light Markdown), in the two shapes the blog needs: pieces to draw (components/blog/Article) and the
// document the writing board edits (components/admin/BlogBoard). What the board writes is exactly what Article can draw.

// ---- inside a line: **bold**, *italic*, `code`, [words](https://link), and \ before a mark that is meant as itself
export type Piece = string | { t: "a"; href: string; kids: Piece[] } | { t: "strong" | "em"; kids: Piece[] } | { t: "code"; text: string };
const TOKEN = /\\([\\*`()|\]$>#+.-])|\[((?:\\.|[^\]\\\n])+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)|\*\*\*((?:\\.|[^*\\\n])+)\*\*\*|\*\*((?:\\.|[^*\\\n]|\*(?:\\.|[^*\\\n])+\*)+?)\*\*|\*((?:\\.|[^*\\\s])(?:\\.|[^*\\\n])*)\*|`([^`\n]+)`/g;
export function pieces(text: string): Piece[] {
  const out: Piece[] = []; let at = 0;
  const say = (s: string) => { if (!s) return; if (typeof out[out.length - 1] === "string") out[out.length - 1] += s; else out.push(s); };
  for (const m of text.matchAll(TOKEN)) {
    say(text.slice(at, m.index)); at = m.index + m[0].length;
    if (m[1]) say(m[1]);
    else if (m[2]) out.push({ t: "a", href: m[3], kids: pieces(m[2]) });
    else if (m[4]) out.push({ t: "strong", kids: [{ t: "em", kids: pieces(m[4]) }] });
    else if (m[5]) out.push({ t: "strong", kids: pieces(m[5]) });
    else if (m[6]) out.push({ t: "em", kids: pieces(m[6]) });
    else out.push({ t: "code", text: m[7] });
  }
  say(text.slice(at)); return out;
}

// ---- a picture or a YouTube video: a line of its own
export const PICTURE = /^(\/blog\/[a-z0-9-]+\.jpg|r2\/notify\/[0-9a-f-]{36}\.jpg)$/;
/** The picture's address: one that ships with the site (/blog/…), or one a writer uploaded (stored like a notification's).
 *  Not under /api/, which robots.txt closes: X, LinkedIn and others wouldn't fetch it for a shared link's preview. */
export const pictureUrl = (p: string) => (p.startsWith("/blog/") ? p : p.replace("r2/notify/", "/pic/"));
export const youtubeId = (s: string) => s.trim().match(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?:[?&#/]\S*)?$/i)?.[1] || null;
export type Media = { t: "pic"; src: string; alt: string; caption: string } | { t: "video"; id: string };
export function media(b: Block): Media | null {
  if (b.t !== "p" || b.lines.length !== 1) return null;
  const m = b.lines[0].match(/^!\[([^\]]*)\]\((\S+?)(?: "([^"]*)")?\)$/);
  if (m) return PICTURE.test(m[2]) ? { t: "pic", src: m[2], alt: m[1], caption: m[3] || "" } : null;
  const id = youtubeId(b.lines[0]); return id ? { t: "video", id } : null;
}

// ---- the board's document
export type Mark = { type: string; attrs?: Record<string, unknown> };
export type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string; marks?: Mark[] };
const flat = (ps: Piece[], marks: Mark[] = []): Node[] => ps.flatMap((p) => {
  const text = (t: string, m: Mark[]) => (t ? [{ type: "text", text: t, ...(m.length ? { marks: m } : {}) }] : []);
  if (typeof p === "string") return text(p, marks);
  if (p.t === "code") return text(p.text, [{ type: "code" }]);
  return flat(p.kids, [...marks, p.t === "a" ? { type: "link", attrs: { href: p.href } } : { type: p.t === "strong" ? "bold" : "italic" }]);
});
const line = (type: string, lines: string[], attrs?: Node["attrs"]): Node => {
  const content = lines.flatMap((l, k) => [...(k ? [{ type: "hardBreak" }] : []), ...flat(pieces(l.replace(/^\u2060/, "")))]);
  return { type, ...(attrs ? { attrs } : {}), ...(content.length ? { content } : {}) };
};
function node(b: Block): Node {
  const m = media(b); if (m) return m.t === "pic" ? { type: "picture", attrs: { src: m.src, alt: m.alt, caption: m.caption } } : { type: "video", attrs: { id: m.id } };
  switch (b.t) {
    case "p": return line("paragraph", b.lines);
    case "h": return line("heading", [b.text], { level: (b.level || 2) > 2 ? 3 : 2 });
    case "math": return line("paragraph", [b.s]);
    case "hr": return { type: "horizontalRule" };
    case "quote": return { type: "blockquote", content: [line("paragraph", b.lines)] };
    case "code": return { type: "codeBlock", ...(b.code ? { content: [{ type: "text", text: b.code }] } : {}) };
    case "table": return { type: "table", content: [b.head, ...b.rows].map((r, j) => ({ type: "tableRow", content: b.head.map((_, x) => ({ type: j ? "tableCell" : "tableHeader", content: [line("paragraph", [r[x] || ""])] })) })) };
    case "list": return { type: b.ordered ? "orderedList" : "bulletList", ...(b.ordered ? { attrs: { start: b.start } } : {}), content: b.items.map((it) => ({ type: "listItem", content: [line("paragraph", it.text), ...it.sub.map(node)] })) };
  }
}
export const toDoc = (md: string): Node => { const content = parse(md).map(node); return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] }; };

const safe = (s: string) => s.replace(/[\\*`]/g, "\\$&").replace(/\]\(/g, "]\\(");
const href = (h: unknown) => encodeURI(decodeURISafe(String(h || ""))).replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\*/g, "%2A");
const decodeURISafe = (s: string) => { try { return decodeURI(s); } catch { return s; } };
/** the words of one block, a string for each line */
function words(n: Node): string[] {
  const lines = [""]; const add = (s: string) => { lines[lines.length - 1] += s; };
  for (const c of n.content || []) {
    if (c.type === "hardBreak") { lines.push(""); continue; }
    const t = (c.text || "").replace(/[\n\u2060]/g, " "); const on = (k: string) => c.marks?.find((m) => m.type === k);
    if (!t.trim()) { add(t); continue; }
    if (on("code")) { add(`\`${t.replace(/`/g, "'")}\``); continue; }
    const [, before, mid, after] = t.match(/^(\s*)([\s\S]*?)(\s*)$/)!; const link = on("link"); // marks hug the words, or they wouldn't be read as marks
    const stars = on("bold") && on("italic") ? "***" : on("bold") ? "**" : on("italic") ? "*" : "";
    const inner = `${stars}${safe(mid)}${stars}`;
    add(`${before}${link ? `[${inner.replace(/\]/g, "\\]")}](${href(link.attrs?.href)})` : inner}${after}`);
  }
  return lines.map((l) => l.trim());
}
/** a line that would be read as a list, a heading… when it is only words */
const plain = (l: string) => l.replace(/^(#{1,6}\s|[-•+]\s|>|\||\$\$|-{3,}$)/, "\\$1").replace(/^\\•/, "\u2060•").replace(/^(\d{1,3})([.)]\s)/, (_, a, b) => `${a}\\${b}`).replace(/^(\*\*(?:\\.|[^*\\])+\*\*:?)$/, "\u2060$1"); // bold on a line of its own stays a bold line, not a heading
const para = (n: Node) => words(n).filter(Boolean).map(plain).join("\n");
const attr = (v: unknown) => String(v || "").replace(/[\n"\]]/g, (c) => (c === '"' ? "”" : c === "]" ? ")" : " ")).trim();
function list(n: Node, pad: string): string {
  let i = Number(n.attrs?.start) || 1;
  return (n.content || []).map((li) => {
    const [first, ...rest] = li.content || []; const lead = `${pad}${n.type === "orderedList" ? `${i++}.` : "-"} `;
    const text = words(first || { type: "paragraph" }).filter(Boolean).map((l, k) => (k ? `${pad}   ${plain(l)}` : l)).join("\n");
    return [`${lead}${text || " "}`, ...rest.map((x) => list(x, `${pad}   `))].join("\n");
  }).join("\n");
}
function block(n: Node): string {
  switch (n.type) {
    case "heading": return words(n).join(" ").trim() ? `${n.attrs?.level === 3 ? "###" : "##"} ${words(n).join(" ")}` : "";
    case "bulletList": case "orderedList": return list(n, "");
    case "blockquote": { const l = (n.content || []).flatMap((p) => words(p)).filter(Boolean); return l.map((x) => `> ${x}`).join("\n"); }
    case "codeBlock": { const t = (n.content || []).map((c) => c.text || "").join("").replace(/```/g, "'''").trim(); return t ? `\`\`\`\n${t}\n\`\`\`` : ""; }
    case "horizontalRule": return "---";
    case "picture": return PICTURE.test(String(n.attrs?.src)) ? `![${attr(n.attrs?.alt)}](${n.attrs?.src}${attr(n.attrs?.caption) ? ` "${attr(n.attrs?.caption)}"` : ""})` : "";
    case "video": return n.attrs?.id ? `https://www.youtube.com/watch?v=${n.attrs.id}` : "";
    case "table": {
      const rows = (n.content || []).map((r) => `| ${(r.content || []).map((c) => (c.content || []).flatMap(words).filter(Boolean).join(" ").replace(/\|/g, "\\|")).join(" | ")} |`);
      return [rows[0], `|${(n.content?.[0]?.content || []).map(() => "---|").join("")}`, ...rows.slice(1)].join("\n");
    }
    default: return para(n);
  }
}
export const toText = (doc: Node): string => (doc.content || []).map(block).filter(Boolean).join("\n\n");
