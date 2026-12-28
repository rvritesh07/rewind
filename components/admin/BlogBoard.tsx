"use client";
// The writing board (Admin → Blog): the article is written on the page it will be read on. Select words to style them,
// + on an empty line adds a picture, video, table… It saves itself; readers see nothing until it's put out.
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { BubbleMenu, FloatingMenu } from "@tiptap/react/menus";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { toDoc, toText, youtubeId, type Node } from "@/lib/blogText";
import { addressOf, isLive, isTemp, postDate, postImage, readMins, TOPICS, type Post } from "@/lib/blogPost";
import type { Version, Work } from "@/lib/blog";
import { SITE } from "@/lib/site";
import Article from "../blog/Article";
import BlogCards from "../blog/Cards";
import { extensions, okLink } from "./boardNodes";
import { fmtDateTime, putPicture } from "./shared";

export type Call = <T = object>(body: object) => Promise<T>;
type D = Pick<Post, "title" | "description" | "image" | "alt" | "topic" | "author" | "seo_title" | "ai" | "talk" | "publish_at">;
const FRESH: D = { title: "", description: "", image: "", alt: "", topic: TOPICS[0], author: "", seo_title: "", ai: 0, talk: 1, publish_at: "" };
const pick = (p: Post): D => Object.fromEntries(Object.keys(FRESH).map((k) => [k, p[k as keyof D]])) as D;
const wordsIn = (s: string) => s.split(/\s+/).filter(Boolean).length;
/** a time as the date box wants it, in this device's own time zone */
const local = (iso: string) => { const d = new Date(iso); return new Date(+d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };

const I: Record<string, ReactNode> = {
  close: <path d="M6 6l12 12M18 6 6 18" />, plus: <path d="M12 5v14M5 12h14" />, more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />, back: <path d="M15 5l-7 7 7 7" />,
  bold: <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" strokeWidth="2.4" />, italic: <path d="M11 5h6M7 19h6M14 5l-4 14" />, link: <path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />,
  quote: <path d="M9 7H5v5h4v1a3 3 0 0 1-3 3M19 7h-4v5h4v1a3 3 0 0 1-3 3" />, ul: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth="2.2" />, ol: <path d="M10 6h10M10 12h10M10 18h10M4 4.5 5.5 4v4M4 12h2.5L4 15.5h2.5" />,
  pic: <path d="M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9h.01" />, video: <path d="M3 6h18v12H3zM10 9.500v5l4.500-2.500z" />, table: <path d="M4 5h16v14H4zM4 10h16M4 14.500h16M10 5v14" />, prompt: <path d="M8 8l-4 4 4 4M16 8l4 4-4 4" />, hr: <path d="M4 12h16" />,
};
const Ic = ({ k }: { k: string }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[k]}</svg>;

/** A picture made small enough for the web; `cover`: also cut to the blog's 16:9. */
async function shrink(f: File, cover: boolean): Promise<Blob> {
  const b = await createImageBitmap(f).catch(() => { throw new Error("Couldn't read that picture."); }); const c = document.createElement("canvas"); const fit = Math.min(1, 1440 / b.width);
  [c.width, c.height] = cover ? [1200, 675] : [Math.round(b.width * fit), Math.round(b.height * fit)];
  const s = cover ? Math.max(1200 / b.width, 675 / b.height) : fit; const w = b.width * s, h = b.height * s; const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, (c.width - w) / 2, (c.height - h) / 2, w, h);
  return new Promise((ok, no) => c.toBlob((o) => (o ? ok(o) : no(new Error("Couldn't read that picture."))), "image/jpeg", 0.85));
}

/** Styles for the selected words. `add` (phones): the + menu's things too, since there is no + beside the line. */
function Bar({ ed, add }: { ed: Editor; add?: () => void }) {
  const [url, setUrl] = useState<string | null>(null); const [bad, setBad] = useState(false);
  const B = ({ k, name, on, go, text }: { k?: string; name: string; on?: boolean; go: () => void; text?: string }) => <button type="button" title={name} aria-label={name} aria-pressed={!!on} onMouseDown={(e) => e.preventDefault()} onClick={go}>{k ? <Ic k={k} /> : <b>{text}</b>}</button>;
  const c = () => ed.chain().focus(); const inCode = ed.isActive("codeBlock");
  if (url !== null) return (
    <form className="bb-link" onSubmit={(e) => { e.preventDefault(); let u = url.trim(); if (u && !okLink(u)) u = /^[\w-]+(\.[\w-]+)+/.test(u) ? `https://${u}` : ""; if (url.trim() && !u) return setBad(true);
      (u ? c().extendMarkRange("link").setLink({ href: u }) : c().extendMarkRange("link").unsetLink()).run(); setUrl(null); }}>
      <input autoFocus value={url} placeholder="Paste a link" aria-label="Link" aria-invalid={bad} onChange={(e) => { setBad(false); setUrl(e.target.value); }} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setUrl(null); ed.commands.focus(); } }} />
      <button>{url.trim() || !ed.isActive("link") ? "Add" : "Remove link"}</button><button type="button" aria-label="Cancel" onClick={() => { setUrl(null); ed.commands.focus(); }}><Ic k="close" /></button></form>);
  return (
    <div className="bb-bar" role="toolbar" aria-label="Style">
      {add && <button type="button" title="Add" aria-label="Add a picture, video, table…" onMouseDown={(e) => e.preventDefault()} onClick={add}><Ic k="plus" /></button>}
      {!inCode && <><B k="bold" name="Bold (Ctrl+B)" on={ed.isActive("bold")} go={() => c().toggleBold().run()} /><B k="italic" name="Italic (Ctrl+I)" on={ed.isActive("italic")} go={() => c().toggleItalic().run()} />
        <B k="link" name="Link (Ctrl+K)" on={ed.isActive("link")} go={() => { setBad(false); setUrl(String(ed.getAttributes("link").href || "")); }} /><i /></>}
      <B text="H" name="Heading" on={ed.isActive("heading", { level: 2 })} go={() => c().toggleHeading({ level: 2 }).run()} /><B text="h" name="Small heading" on={ed.isActive("heading", { level: 3 })} go={() => c().toggleHeading({ level: 3 }).run()} />
      <B k="quote" name="Quote" on={ed.isActive("blockquote")} go={() => c().toggleBlockquote().run()} /><B k="ul" name="List" on={ed.isActive("bulletList")} go={() => c().toggleBulletList().run()} /><B k="ol" name="Numbered list" on={ed.isActive("orderedList")} go={() => c().toggleOrderedList().run()} />
    </div>);
}

// where the menus sit and when they show. Kept out here: new ones on every keystroke would make the menus start over, for ever
type At = { editor: Editor; from: number; to: number };
const ABOVE = { placement: "top", offset: 10 } as const, BELOW = { placement: "bottom", offset: 10 } as const, BESIDE = { placement: "left-start", offset: 12, flip: false, shift: false } as const;
const onWords = ({ editor: x, from, to }: At) => from !== to && !x.isActive("picture") && !x.isActive("video"), inTable = ({ editor: x, from, to }: At) => from === to && x.isActive("table");

type Props = { start?: Post; work?: Work; full: boolean; name: string; token: string; call: Call; me: string; done: (note?: string) => void };
export default function BlogBoard({ start, work, full, name, token, call, me, done }: Props) {
  const first = work || start; const [d, setD] = useState<D>(first ? pick(first) : { ...FRESH, author: name, publish_at: new Date(Date.now() + 86400_000).toISOString() });
  const [body, setBody] = useState(first?.body || ""); const [view, setView] = useState<"write" | "look" | "put" | "past" | "keys">(start?.status === "gone" || (!full && start && start.status !== "draft") ? "look" : "write");
  const [slug, setSlug] = useState(start?.slug || ""); const [saved, setSaved] = useState<"" | "yes" | "busy" | "no">(""); const [err, setErr] = useState(""); const [stuck, setStuck] = useState(false);
  const [plus, setPlus] = useState(false); const [menu, setMenu] = useState(false); const [busy, setBusy] = useState(""); const [note, setNote] = useState(""); const [changed, setChanged] = useState(!!work);
  const live = !!start && isLive(start), sched = !!start && start.status === "on" && !live, locked = view === "look" && (start?.status === "gone" || (!full && start?.status !== "draft" && !!start));
  const now = useRef({ d, body, slug, seen: work?.at ?? (start?.status === "draft" ? start.updated_at : "") }); now.current.d = d; now.current.body = body;
  const dirty = useRef(false); const timer = useRef(0); const running = useRef<Promise<void> | null>(null); const file = useRef<HTMLInputElement>(null); const forCover = useRef(false); const edRef = useRef<Editor | null>(null);

  // ---- saving: a second after the last change, one at a time
  const save = useCallback(async (): Promise<void> => {
    clearTimeout(timer.current); if (running.current) { await running.current; } if (!dirty.current) return;
    dirty.current = false; setSaved("busy"); const n = now.current; const post = { ...n.d, body: n.body };
    running.current = (async () => {
      try {
        if (!n.slug) { const r = await call<{ slug: string; at: string }>({ action: "start", post }); n.slug = r.slug; n.seen = r.at; setSlug(r.slug); }
        else n.seen = (await call<{ at: string }>({ action: "auto", slug: n.slug, seen: n.seen, post })).at;
        setErr(""); setSaved(dirty.current ? "busy" : "yes");
      } catch (e) {
        const m = (e as Error & { status?: number }); dirty.current = true; setSaved("no"); setErr(m.message);
        if (m.status === 409 || m.status === 403 || m.status === 404) setStuck(true); else timer.current = window.setTimeout(() => void save(), 5000); // no internet: tries again by itself
      }
    })(); await running.current; running.current = null;
  }, [call]);
  const touch = useCallback(() => { dirty.current = true; setChanged(true); setNote(""); setSaved((s) => (s === "no" ? s : "busy")); clearTimeout(timer.current); timer.current = window.setTimeout(() => void save(), 1000); }, [save]);
  const set = (x: Partial<D>) => { setD((v) => ({ ...v, ...x })); touch(); };
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => { if (dirty.current) { void save(); e.preventDefault(); } }; const hide = () => { if (document.visibilityState === "hidden") void save(); };
    addEventListener("beforeunload", leave); document.addEventListener("visibilitychange", hide); return () => { removeEventListener("beforeunload", leave); document.removeEventListener("visibilitychange", hide); clearTimeout(timer.current); };
  }, [save]);
  const close = async () => { if (busy) return; await save(); if (dirty.current && !window.confirm("Your last changes aren't saved. Leave anyway?")) return; dirty.current = false; done(); };

  // ---- the page
  const addPics = useCallback(async (files: File[], at?: number) => {
    for (const f of files.filter((x) => x.type.startsWith("image/"))) {
      const ed = edRef.current; if (!ed) return; const key = crypto.randomUUID(), pic = { type: "picture", attrs: { key, local: URL.createObjectURL(f) } };
      const c = ed.chain().focus(); (at == null ? c.insertContent(pic) : c.insertContentAt(at, pic)).run();
      const find = () => { let hit = -1; ed.state.doc.descendants((n, p) => { if (n.type.name === "picture" && n.attrs.key === key) hit = p; }); return hit; };
      try { const src = await putPicture(await shrink(f, false), token); const p = find(); if (p >= 0) ed.view.dispatch(ed.state.tr.setNodeMarkup(p, undefined, { ...ed.state.doc.nodeAt(p)!.attrs, src })); }
      catch (e) { const p = find(); if (p >= 0) ed.view.dispatch(ed.state.tr.delete(p, p + 1)); setNote((e as Error).message || "That picture couldn't be added."); }
    }
  }, [token]);
  const ed = useEditor({
    extensions, content: toDoc(first?.body || "") as object, immediatelyRender: false, shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { class: "bl-text bb-text", "aria-label": "Article", role: "textbox", "aria-multiline": "true" },
      handlePaste: (_v, e) => {
        const files = [...(e.clipboardData?.files || [])]; const text = e.clipboardData?.getData("text/plain") || ""; const E = edRef.current; if (!E) return false;
        if (files.some((f) => f.type.startsWith("image/")) && !text) { void addPics(files); return true; }
        const { $from, empty } = E.state.selection; const id = youtubeId(text);
        if (id && empty && $from.parent.type.name === "paragraph" && !$from.parent.content.size && $from.depth === 1) return E.commands.insertContent({ type: "video", attrs: { id } });
        // an article copied as plain text with ## and ** in it (from an AI chat, notes) arrives styled
        if (!e.clipboardData?.getData("text/html") && !E.isActive("codeBlock") && /^(#{1,4} |[-*] |\d+\. |> |```|\|.+\|)|\*\*[^*\n]+\*\*/m.test(text)) return E.commands.insertContent(toDoc(text).content as object[]);
        return false;
      },
      handleDrop: (v, e, _s, moved) => { const files = [...(e.dataTransfer?.files || [])]; if (moved || !files.length) return false; void addPics(files, v.posAtCoords({ left: e.clientX, top: e.clientY })?.pos); return true; },
    },
    onUpdate: ({ editor }) => { const t = toText(editor.getJSON() as Node); if (t !== now.current.body) { now.current.body = t; setBody(t); touch(); } },
  });
  useEffect(() => { edRef.current = ed; }, [ed]);
  useEffect(() => { if (ed && !ed.isActive("paragraph")) setPlus(false); }); // the + menu belongs to an empty line
  const choose = (cover: boolean) => { forCover.current = cover; file.current?.click(); };
  const cover = async (f: File) => { setBusy("cover"); setNote(""); try { set({ image: await putPicture(await shrink(f, true), token) }); } catch (e) { setNote((e as Error).message); } finally { setBusy(""); } };
  const c = () => { setPlus(false); return ed!.chain().focus(); };
  const ADD: [string, string, () => void][] = [["pic", "Picture", () => { setPlus(false); choose(false); }], ["video", "YouTube video", () => c().insertContent({ type: "video", attrs: { id: "" } }).run()], ["ul", "List", () => c().toggleBulletList().run()], ["ol", "Numbered list", () => c().toggleOrderedList().run()],
    ["table", "Table", () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()], ["quote", "Quote", () => c().toggleBlockquote().run()], ["prompt", "Text to copy", () => c().toggleCodeBlock().run()], ["hr", "Line between parts", () => c().setHorizontalRule().run()]];
  const AddList = <div className="bb-add" role="menu">{ADD.map(([k, l, go]) => <button key={k} type="button" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={go}><Ic k={k} />{l}</button>)}</div>;

  // ---- what happens to it
  const act = async (action: string, extra: object, said: string) => { setBusy(action); setNote(""); try { await save(); if (dirty.current) throw new Error("Your last changes aren't saved yet. Try again in a moment."); await call({ action, slug: now.current.slug, ...extra }); dirty.current = false; done(said); } catch (e) { setNote((e as Error).message); setBusy(""); } };
  const copyLink = async () => { setMenu(false); setNote(""); try { await save(); const { path } = await call<{ path: string }>({ action: "link", slug: now.current.slug }); await navigator.clipboard.writeText(location.origin + path); setNote("Link copied. Anyone who has it can read this draft."); } catch (e) { setNote((e as Error).message); } };
  const words = wordsIn(body); const shown: Post = { ...(start || ({} as Post)), ...d, body, slug: slug || "draft" };
  const state = stuck ? "Not saved" : saved === "busy" ? "Saving…" : saved === "no" ? "Not saved yet, trying again" : saved === "yes" ? "Saved" : "";
  const kind = start?.status === "gone" ? "Deleted" : live ? (changed ? "Live, with changes readers can't see yet" : "Live") : sched ? `Goes live ${fmtDateTime(start!.publish_at)}` : start?.ready ? (full ? "Draft, ready for you" : "Sent to the admin") : "Draft";
  const main = !full ? (start?.ready ? "" : "Send for review") : live ? "Update" : "Publish";
  const item = (label: string, go: () => void, red = false) => <button type="button" role="menuitem" className={red ? "red" : ""} onClick={go}>{label}</button>;

  return (
    <div className="bb">
      <header className="bb-top">
        {view === "write" || locked ? <button type="button" className="em-x" aria-label="Close" disabled={!!busy} onClick={() => void close()}><Ic k="close" /></button> : <button type="button" className="em-x" aria-label="Back to writing" onClick={() => setView("write")}><Ic k="back" /></button>}
        <div className="bb-state"><b>{kind}</b><span role="status">{[state, words ? `${words.toLocaleString("en-IN")} words, ${readMins(body)} min read` : ""].filter(Boolean).join(" · ")}</span></div>
        {!locked && <button type="button" className="btn btn-sm bb-wide" aria-pressed={view === "look"} onClick={() => setView(view === "look" ? "write" : "look")}>{view === "look" ? "Write" : "Preview"}</button>}
        {start?.status === "gone" ? full && <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => void act("restore", {}, "It's back, as a draft.")}>Bring back</button>
          : main && !locked && view !== "put" && <button type="button" className="btn btn-primary btn-sm" disabled={!!busy || stuck} onClick={() => { void save(); setView("put"); }}>{main}</button>}
        {!locked && <div className="bb-more"><button type="button" className="em-x" aria-label="More" aria-expanded={menu} onClick={() => setMenu(!menu)}><Ic k="more" /></button>
          {menu && <div className="bb-menu" role="menu" onClick={() => setMenu(false)}>
            {item("Preview", () => setView("look"))}
            {slug && item("Copy a link to the draft", () => void copyLink())}
            {slug && item("Earlier versions", () => setView("past"))}
            {live && item("Open on the site", () => window.open(`/blog/${slug}`, "_blank", "noopener"))}
            {changed && start?.status === "on" && item("Throw away these changes", () => { if (window.confirm("Throw away the changes readers haven't seen? The article stays as it is on the site.")) { dirty.current = false; void act("discard", {}, "Changes thrown away."); } })}
            {full && !!start?.ready && item("Hand back to the writer", () => void act("back", {}, `Handed back to ${d.author}.`))}
            {full && start?.status === "on" && item(live ? "Take it off the site" : "Stop it going out", () => { if (window.confirm(live ? "Take it off the site? It becomes a draft again." : "Stop it going out? It becomes a draft again.")) void act("unpublish", {}, "It's a draft again."); })}
            {item("Shortcuts", () => setView("keys"))}
            {slug && item("Delete", () => { if (window.confirm(`Delete “${d.title || "this draft"}”? You can bring it back from Deleted.`)) void act("delete", {}, `Deleted “${d.title || "Untitled"}”.`); }, true)}
          </div>}</div>}
      </header>
      {(err && saved === "no" || note || stuck) && <p className={`nf-note em-note bb-note ${stuck || saved === "no" ? "bad" : /copied/.test(note) ? "ok" : "bad"}`} role="alert">{stuck || saved === "no" ? err : note}</p>}
      <input ref={file} type="file" accept="image/*" multiple={!forCover.current} hidden onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ""; if (f.length) { if (forCover.current) void cover(f[0]); else void addPics(f); } }} />

      <div className="bb-scroll" hidden={view !== "write"} onClick={() => setMenu(false)}>
        {ed && <div className="bb-touch"><Bar ed={ed} add={() => setPlus(!plus)} />{plus && AddList}</div>}
        <div className="bl-art bb-page">
          <Grow className="bb-title" label="Title" value={d.title} max={140} set={(title) => set({ title })} enter=".bb-sum" autoFocus={!start} />
          <Grow className="bb-sum" label="One line that says what it's about" value={d.description} max={220} set={(description) => set({ description })} enter=".bb-text" />
          {d.image ? <div className="bb-cover"><img className="bl-hero" src={postImage(d.image)} alt={d.alt} /><div><button type="button" onClick={() => choose(true)}>{busy === "cover" ? "Adding…" : "Change"}</button><button type="button" onClick={() => set({ image: "" })}>Remove</button></div></div>
            : <button type="button" className="bb-nocover" disabled={busy === "cover"} onClick={() => choose(true)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void cover(f); }}><Ic k="pic" />{busy === "cover" ? "Adding…" : "Add a cover picture"}</button>}
          {ed && <><BubbleMenu editor={ed} className="bb-bubble" options={ABOVE} shouldShow={onWords}><Bar ed={ed} /></BubbleMenu>
            <BubbleMenu editor={ed} pluginKey="table" className="bb-bubble bb-tbl" options={BELOW} shouldShow={inTable}><div className="bb-bar" role="toolbar" aria-label="Table">
              {([["Row +", "addRowAfter"], ["Column +", "addColumnAfter"], ["Row −", "deleteRow"], ["Column −", "deleteColumn"], ["Remove table", "deleteTable"]] as const).map(([l, k]) => <button key={k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => ed.chain().focus()[k]().run()}><b>{l}</b></button>)}</div></BubbleMenu>
            <FloatingMenu editor={ed} className="bb-plus" options={BESIDE}><button type="button" aria-label="Add a picture, video, table…" aria-expanded={plus} onMouseDown={(e) => e.preventDefault()} onClick={() => setPlus(!plus)}><Ic k={plus ? "close" : "plus"} /></button>{plus && AddList}</FloatingMenu></>}
          <EditorContent editor={ed} />
        </div>
      </div>
      {view === "look" && <Look p={start?.status === "on" ? shown : { ...shown, publish_at: "" }} />}
      {view === "put" && <PutOut d={d} set={set} body={body} slug={slug} live={live} sched={sched} full={full} busy={busy} choose={() => choose(true)} go={(extra) => void act(full ? "put" : "ready", full ? { post: { ...now.current.d, body: now.current.body, ...extra.post }, address: extra.address } : {}, full ? extra.said : "Sent. The admin will check it and put it out.")} />}
      {view === "past" && <Past slug={slug} me={me} token={token} use={async (v) => { await save(); if (dirty.current || !(await call({ action: "keep", slug: now.current.slug }).then(() => true, () => false))) return setNote("That didn't work. Try again in a moment."); set({ title: v.title, description: v.description }); ed?.commands.setContent(toDoc(v.body) as object); now.current.body = v.body; setBody(v.body); touch(); setView("write"); }} />}
      {view === "keys" && <div className="bb-scroll"><div className="bb-page"><h2>Shortcuts</h2><dl className="bb-keys">{KEYS.map(([k, w]) => <div key={k}><dt>{k}</dt><dd>{w}</dd></div>)}</dl></div></div>}
    </div>
  );
}
const KEYS = [["Ctrl + B", "Bold"], ["Ctrl + I", "Italic"], ["Ctrl + Z", "Undo"], ["Ctrl + Shift + Z", "Do it again"], ["## and a space", "Heading"], ["### and a space", "Small heading"], ["- and a space", "List"], ["1. and a space", "Numbered list"], ["> and a space", "Quote"], ["```", "Text to copy"], ["---", "Line between parts"], ["Shift + Enter", "New line in the same paragraph"], ["Paste a YouTube link on an empty line", "The video"], ["Paste or drop a picture", "The picture"]];

/** A box that is as tall as its words. Enter goes on to the next one. */
function Grow({ className, label, value, max, set, enter, autoFocus }: { className: string; label: string; value: string; max: number; set: (v: string) => void; enter: string; autoFocus?: boolean }) {
  const r = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const fit = () => { const t = r.current; if (t) { t.style.height = "auto"; t.style.height = `${t.scrollHeight}px`; } }; fit(); addEventListener("resize", fit); return () => removeEventListener("resize", fit); }, [value]);
  return <textarea ref={r} className={className} rows={1} placeholder={label} aria-label={label} maxLength={max} value={value} autoFocus={autoFocus} onChange={(e) => set(e.target.value.replace(/\n/g, " "))}
    onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); r.current?.closest(".bb-page")?.querySelector<HTMLElement>(enter)?.focus(); } }} />;
}

export const Read = ({ p }: { p: Pick<Post, "title" | "description" | "image" | "alt" | "body" | "author" | "topic" | "publish_at"> }) => (
  <article className="bl-art"><header><span className="bl-crumb">Blog · {p.topic}</span><h1>{p.title || "No title yet"}</h1><p>{p.description}</p><span className="bl-meta">{p.author}{p.publish_at ? ` · ${postDate(p.publish_at)}` : ""} · {readMins(p.body)} min read</span></header>
    {p.image && <img className="bl-hero" src={postImage(p.image)} alt={p.alt} />}<Article text={p.body} /></article>);
function Look({ p }: { p: Post }) {
  const [phone, setPhone] = useState(false);
  return <div className="bb-scroll"><div className="bb-seg" role="group" aria-label="Screen">{([["Laptop", false], ["Phone", true]] as const).map(([l, v]) => <button key={l} type="button" aria-pressed={phone === v} onClick={() => setPhone(v)}>{l}</button>)}</div><div className={phone ? "bb-phone" : "bb-page"}><Read p={p} /></div></div>;
}

/** The last look before it goes out: how it appears elsewhere, its details, and what is still missing. */
function PutOut({ d, set, body, slug, live, sched, full, busy, choose, go }: { d: D; set: (x: Partial<D>) => void; body: string; slug: string; live: boolean; sched: boolean; full: boolean; busy: string; choose: () => void; go: (x: { post: object; address: string; said: string }) => void }) {
  const [address, setAddress] = useState(""); const [later, setLater] = useState(sched); const [day, setDay] = useState(local(d.publish_at && Date.parse(d.publish_at) > Date.now() ? d.publish_at : new Date(Date.now() + 86400_000).toISOString()));
  const fresh = !slug || isTemp(slug); const at = fresh ? addressOf(address || d.title) || "your-title" : slug; const n = wordsIn(body); const pics = body.match(/^!\[\]/gm)?.length || 0;
  const must: [boolean, string][] = [[d.title.trim().length >= 8, "A title"], [d.description.trim().length >= 40, `A one-line summary, 40 letters or more (${d.description.trim().length} now)`], [!!d.image, "A cover picture"], [n >= 300, `At least 300 words (${n} now)`]];
  const nice: [boolean, string][] = [[!!d.alt.trim(), "Say what the cover picture shows"], [(body.match(/^## /gm)?.length || 0) >= 2, "Two or more headings, so it's easy to skim"], [/\]\(https?:/.test(body), "A link to where your facts come from"], [!pics, "Say what each picture shows"]];
  const ok = must.every(([x]) => x); const when = new Date(day); const past = later && !(+when > Date.now());
  const Tick = ({ list }: { list: [boolean, string][] }) => <ul className="bb-ticks">{list.map(([x, l]) => <li key={l} className={x ? "ok" : ""}><span role="img" aria-label={x ? "Done:" : "Still to do:"}>{x ? "✓" : ""}</span>{l}</li>)}</ul>;
  return (
    <div className="bb-scroll"><div className="bb-put form">
      <div className="bb-seen">
        <h2>On the blog</h2><div inert className="bb-card"><BlogCards list={[{ ...d, slug: at, image: d.image || "/blog/none.jpg", publish_at: later ? when.toISOString() : live ? d.publish_at : new Date().toISOString() }]} /></div>
        {!d.image && <button type="button" className="btn btn-sm" onClick={choose}>{busy === "cover" ? "Adding…" : "Add a cover picture"}</button>}
        <h2>On Google</h2><div className="bb-google"><small>{new URL(SITE.url).host} › blog › {at}</small><b>{(d.seo_title || d.title || "Your title").slice(0, 60)}{(d.seo_title || d.title).length > 60 ? "…" : ""}</b><p>{(d.description || "Your one-line summary shows here.").slice(0, 155)}{d.description.length > 155 ? "…" : ""}</p></div>
      </div>
      <div className="bb-fields">
        <div className="field"><label htmlFor="bb-d">One-line summary</label><textarea id="bb-d" className="input" rows={3} maxLength={220} value={d.description} onChange={(e) => set({ description: e.target.value.replace(/\n/g, " ") })} /></div>
        <div className="field"><label htmlFor="bb-a">What the cover picture shows</label><input id="bb-a" className="input" maxLength={200} value={d.alt} onChange={(e) => set({ alt: e.target.value })} /></div>
        <div className="em-two"><div className="field"><label htmlFor="bb-t">Topic</label><div className="select"><select id="bb-t" className="input" value={d.topic} onChange={(e) => set({ topic: e.target.value })}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></div></div>
          <div className="field"><label htmlFor="bb-w">Written by</label><input id="bb-w" className="input" maxLength={60} value={d.author} onChange={(e) => set({ author: e.target.value })} /></div></div>
        <details className="bb-extra"><summary>Google title, address and more</summary>
          <div className="field"><label htmlFor="bb-g">Title on Google, if it should differ ({(d.seo_title || d.title).length}/60)</label><input id="bb-g" className="input" maxLength={70} placeholder={d.title} value={d.seo_title} onChange={(e) => set({ seo_title: e.target.value })} /></div>
          {fresh && full && <div className="field"><label htmlFor="bb-s">Address (it can&apos;t change later)</label><input id="bb-s" className="input" maxLength={90} placeholder={addressOf(d.title)} value={address} onChange={(e) => setAddress(e.target.value)} /></div>}
          <label className="bb-check"><input type="checkbox" checked={!!d.talk} onChange={(e) => set({ talk: e.target.checked ? 1 : 0 })} /> Readers can comment</label>
          <label className="bb-check"><input type="checkbox" checked={!!d.ai} onChange={(e) => set({ ai: e.target.checked ? 1 : 0 })} /> Written with AI help (the article says so at the end)</label></details>
        <h3>Needed</h3><Tick list={must} /><h3>Worth doing</h3><Tick list={nice} />
        {full && !live && <fieldset className="bb-when"><legend>When</legend><label className="bb-check"><input type="radio" name="bb-when" checked={!later} onChange={() => setLater(false)} /> Now</label><label className="bb-check"><input type="radio" name="bb-when" checked={later} onChange={() => setLater(true)} /> On a day</label>
          {later && <input type="datetime-local" className="input" aria-label="Day and time" value={day} min={local(new Date().toISOString())} onChange={(e) => setDay(e.target.value)} />}</fieldset>}
        <button type="button" className="btn btn-primary bb-go" disabled={!!busy || !ok || past} onClick={() => go({ address, post: live ? {} : { publish_at: later ? when.toISOString() : new Date().toISOString() }, said: live ? "Updated. Readers see the new version now." : later ? `It goes live by itself on ${fmtDateTime(when)}.` : "It's live." })}>
          {busy === "put" || busy === "ready" ? "One moment…" : !full ? "Send for review" : live ? "Update the article" : later ? "Schedule it" : "Publish now"}</button>
        {!ok && <p className="hint">Finish what&apos;s needed first. Your draft is saved.</p>}{past && <p className="hint">That time has passed. Pick a later one.</p>}
      </div>
    </div></div>
  );
}

function Past({ slug, token, me, use }: { slug: string; token: string; me: string; use: (v: Version) => void }) {
  const [list, setList] = useState<Version[] | null>(null); const [on, setOn] = useState(0); const [err, setErr] = useState("");
  useEffect(() => { fetch(`/api/admin/blog?versions=${slug}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" }).then((r) => r.json()).then((j) => (j.versions ? setList(j.versions) : setErr(j.error))).catch(() => setErr("The versions didn't load. Try again.")); }, [slug, token]);
  const v = list?.[on];
  return (
    <div className="bb-past"><nav aria-label="Versions">{err && <p className="hint" role="alert">{err}</p>}{!list && !err && <p className="hint">Loading…</p>}{list && !list.length && <p className="hint">No earlier versions yet. One is kept every ten minutes while you write.</p>}
      {list?.map((x, k) => <button key={x.id} type="button" aria-pressed={k === on} onClick={() => setOn(k)}><b>{fmtDateTime(x.at)}</b><small>{wordsIn(x.body).toLocaleString("en-IN")} words{x.by && x.by !== me ? ", someone else" : ""}</small></button>)}</nav>
      {v && <div className="bb-scroll"><div className="bb-page"><button type="button" className="btn btn-primary btn-sm" onClick={() => { if (window.confirm("Go back to this version? What you have now stays in the list.")) use(v); }}>Use this version</button>
        <article className="bl-art"><header><h1>{v.title}</h1><p>{v.description}</p></header><Article text={v.body} /></article></div></div>}</div>
  );
}
