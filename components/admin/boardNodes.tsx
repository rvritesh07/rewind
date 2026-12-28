"use client";
// What an article can hold besides words, as the writing board edits it: a picture with its caption, a YouTube video,
// and lists, quotes and table cells kept to what the published page can draw (lib/blogText).
import { mergeAttributes, Node } from "@tiptap/core";
import Blockquote from "@tiptap/extension-blockquote";
import { ListItem } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useState } from "react";
import { pictureUrl, youtubeId } from "@/lib/blogText";

function PictureView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const { src, local, alt, caption } = node.attrs as { src: string; local: string; alt: string; caption: string };
  return (
    <NodeViewWrapper as="figure" className={`bb-pic${selected ? " on" : ""}`}>
      <img src={src ? pictureUrl(src) : local} alt={alt} data-drag-handle="" />
      {!src && <span className="bb-wait" role="status">Adding the picture…</span>}
      <button type="button" className="bb-off" onClick={deleteNode}>Remove</button>
      <input value={caption} maxLength={200} placeholder="Caption (optional)" aria-label="Caption" onChange={(e) => updateAttributes({ caption: e.target.value })} />
      <input value={alt} maxLength={200} placeholder="What the picture shows, for people who can't see it" aria-label="What the picture shows" onChange={(e) => updateAttributes({ alt: e.target.value })} />
    </NodeViewWrapper>
  );
}
const Picture = Node.create({
  name: "picture", group: "block", atom: true, draggable: true,
  addAttributes: () => ({ src: { default: "" }, alt: { default: "" }, caption: { default: "" }, key: { default: "" }, local: { default: "" } }),
  parseHTML: () => [{ tag: "figure[data-pic]", getAttrs: (e) => ({ src: e.getAttribute("data-pic"), alt: e.getAttribute("data-alt") || "", caption: e.getAttribute("data-cap") || "" }) }],
  renderHTML: ({ node: n }) => ["figure", { "data-pic": n.attrs.src, "data-alt": n.attrs.alt, "data-cap": n.attrs.caption }],
  addNodeView: () => ReactNodeViewRenderer(PictureView),
});

function VideoView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const id = String(node.attrs.id || ""); const [err, setErr] = useState(false);
  const take = (v: string) => { const x = youtubeId(v); if (x) updateAttributes({ id: x }); else setErr(!!v.trim()); };
  return (
    <NodeViewWrapper className={`bb-pic${selected ? " on" : ""}`}>
      {id ? <div className="bl-video" data-drag-handle=""><img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="YouTube video" /><i aria-hidden="true" /></div>
        : <><input autoFocus placeholder="Paste a YouTube link" aria-label="YouTube link" onChange={(e) => take(e.target.value)} />{err && <small role="alert">That isn&apos;t a YouTube video link.</small>}</>}
      <button type="button" className="bb-off" onClick={deleteNode}>Remove</button>
    </NodeViewWrapper>
  );
}
const Video = Node.create({
  name: "video", group: "block", atom: true, draggable: true,
  addAttributes: () => ({ id: { default: "" } }),
  parseHTML: () => [{ tag: "div[data-video]", getAttrs: (e) => ({ id: e.getAttribute("data-video") }) }],
  renderHTML: ({ node: n, HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-video": n.attrs.id })],
  addNodeView: () => ReactNodeViewRenderer(VideoView),
});

export const okLink = (u: string) => /^(https?:\/\/[^\s/]|\/(?!\/))/.test(u);
export const extensions = [
  StarterKit.configure({ heading: { levels: [2, 3] }, strike: false, underline: false, listItem: false, blockquote: false, link: { openOnClick: false, defaultProtocol: "https", isAllowedUri: (u) => okLink(u || "") } }),
  ListItem.extend({ content: "paragraph (bulletList | orderedList)*" }), Blockquote.extend({ content: "paragraph+" }),
  Table.configure({ resizable: false }), TableRow, TableHeader.extend({ content: "paragraph" }), TableCell.extend({ content: "paragraph" }),
  Picture, Video, Placeholder.configure({ placeholder: ({ node }) => (node.type.name === "heading" ? "Heading" : node.type.name === "codeBlock" ? "Text to copy, such as a prompt" : "Tell your story…"), showOnlyCurrent: true }),
];
