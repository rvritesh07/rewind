"use client";
// Admin → Blog: every article by what happens to it next: going out (soonest first), drafts, live, deleted. Tap one to
// read it as students will, then change it, publish it now or delete it. Scheduled ones go live by themselves.
import { useCallback, useEffect, useRef, useState } from "react";
import { client } from "@/lib/authClient";
import { isLive, postImage, readMins, TOPICS, type Post } from "@/lib/blogPost";
import type { Comment } from "@/lib/commentRule";
import Article from "../blog/Article";
import { fmtDateTime, putPicture } from "./shared";
import "./emails.css";
import "../blog/blog.css";
import "./blog.css";

const CROSS = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
const when = (p: Post) => p.status === "gone" ? "Deleted" : p.status === "draft" ? "Draft" : `${isLive(p) ? "Live since" : "Goes live"} ${fmtDateTime(p.publish_at)}`;
/** a time as the date box wants it, in this device's own time zone */
const local = (iso: string) => { const d = new Date(iso); return new Date(+d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };

export default function Blog() {
  const [token, setToken] = useState(""); const [me, setMe] = useState({ id: "", name: "" }); const [list, setList] = useState<Post[] | null>(null); const [talk, setTalk] = useState<(Comment & { slug: string; title: string })[]>([]);
  const [open, setOpen] = useState<string | null>(null); // the article on screen, or "new"
  const [edit, setEdit] = useState(false); const [busy, setBusy] = useState(""); const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const box = useRef<HTMLDialogElement>(null); const dirty = useRef(false);
  useEffect(() => { client.auth.getSession().then(({ data }) => { const u = data.session?.user; setMe({ id: u?.id || "", name: u?.user_metadata.full_name || "" }); setToken(data.session?.access_token || ""); }); }, []);
  const call = useCallback(async (body?: object) => {
    const r = await fetch("/api/admin/blog", { method: body ? "POST" : "GET", cache: "no-store", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Failed (${r.status})`); setList(j.list); setTalk(j.comments || []); dispatchEvent(new Event("rw:inbox"));
  }, [token]);
  useEffect(() => { if (token) call().catch((e) => setNote({ ok: false, text: (e as Error).message })); }, [token, call]);
  useEffect(() => { const d = box.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);

  const cur = list?.find((p) => p.slug === open);
  const show = (s: string) => { setNote(null); setEdit(false); dirty.current = false; setOpen(s); };
  const leave = () => !dirty.current || window.confirm("Leave without saving your changes?");
  const act = async (action: string, p: Post, done: string) => {
    if (action === "publish" && !window.confirm(`Publish “${p.title}” now? Everyone will be able to read it.`)) return;
    setBusy(action); setNote(null);
    try { await call({ action, slug: p.slug }); setNote({ ok: true, text: done }); if (action === "delete") setOpen(null); } catch (e) { setNote({ ok: false, text: (e as Error).message }); } finally { setBusy(""); }
  };
  const comment = async (action: string, id: string) => { setBusy(action); setNote(null); try { await call({ action, id }); } catch (e) { setNote({ ok: false, text: (e as Error).message }); } finally { setBusy(""); } };
  const save = async (post: object, p?: Post) => { await call(p ? { action: "edit", slug: p.slug, post } : { action: "new", post }); dirty.current = false; setNote({ ok: true, text: "Saved." }); if (p) setEdit(false); else setOpen(null); };
  const said = note && <p className={`nf-note em-note ${note.ok ? "ok" : "bad"}`} role="status">{note.text}</p>;
  const groups: [string, Post[]][] = [["Going out", (list || []).filter((p) => p.status === "on" && !isLive(p)).reverse()], ["Drafts", (list || []).filter((p) => p.status === "draft")], ["Live", (list || []).filter((p) => isLive(p))], ["Deleted", (list || []).filter((p) => p.status === "gone")]];

  return (
    <div className="ab">
      <button type="button" className="btn btn-primary" onClick={() => show("new")}>New article</button>
      {!open && said}
      {!list ? !note && <p className="hint">Loading…</p> : groups.map(([name, posts]) => posts.length > 0 && (
        <section key={name}><h2>{name} <span>{posts.length}</span></h2>
          <ul>{posts.map((p) => <li key={p.slug}><button type="button" onClick={() => show(p.slug)}>
            {p.image ? <img src={postImage(p.image)} alt="" loading="lazy" /> : <i aria-hidden="true" />}
            <span><b>{p.title}</b><small>{when(p)} · {p.topic}</small></span></button></li>)}</ul></section>))}
      {talk.length > 0 && <section><h2>Comments <span>{talk.length}</span></h2>
        <ul>{talk.map((c) => <li key={c.id} className="ab-c"><p><b>{c.name}</b> on <a href={`/blog/${c.slug}#comments`} target="_blank" rel="noreferrer">{c.title}</a> · {fmtDateTime(c.at)}{c.held && <em>Waiting for you</em>}</p><p>{c.body}</p>
          <div>{c.held && <button type="button" className="btn btn-sm btn-primary" disabled={!!busy} onClick={() => void comment("comment-pass", c.id)}>Show it</button>}<button type="button" className="btn btn-sm btn-danger" disabled={!!busy} onClick={() => { if (window.confirm("Delete this comment and the replies under it?")) void comment("comment-drop", c.id); }}>Delete</button></div></li>)}</ul></section>}
      {list && !list.length && <p className="hint">No articles yet.</p>}

      <dialog ref={box} className="em-box ab-box" aria-label={cur?.title || "New article"} onClose={() => setOpen(null)} onCancel={(e) => { if (busy || !leave()) e.preventDefault(); }}>
        {(open === "new" || (cur && edit)) && <Form key={open} old={cur} token={token} touch={() => { dirty.current = true; }} me={list?.find((p) => p.author_id === me.id)?.author || me.name} save={(x) => save(x, cur)} close={() => { if (!leave()) return; dirty.current = false; if (cur) setEdit(false); else setOpen(null); }} />}
        {cur && !edit && <>
          <header className="em-top"><button type="button" className="em-x" aria-label="Close" disabled={!!busy} onClick={() => setOpen(null)}>{CROSS}</button><div><b>{cur.title}</b><span>{when(cur)}</span></div></header>
          <div className="ab-read"><Read p={cur} /></div>
          <footer className="em-acts">{said}
            {cur.status === "gone" ? <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void act("restore", cur, "It's back, as a draft.")}>Bring back</button> : <>
              {isLive(cur) ? <a className="btn btn-primary" href={`/blog/${cur.slug}`} target="_blank" rel="noreferrer">Open on the site</a> : <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void act("publish", cur, "It's live.")}>{busy === "publish" ? "Publishing…" : "Publish now"}</button>}
              <button type="button" className="btn" disabled={!!busy} onClick={() => { setNote(null); setEdit(true); }}>Edit</button>
              <button type="button" className="btn btn-danger" disabled={!!busy} onClick={() => void act("delete", cur, `Deleted “${cur.title}”. It's under Deleted if you want it back.`)}>Delete</button></>}
          </footer></>}
      </dialog>
    </div>
  );
}

const Read = ({ p }: { p: Pick<Post, "title" | "description" | "image" | "alt" | "body"> }) => (
  <article className="bl-art"><header><h1>{p.title || "No title yet"}</h1><p>{p.description}</p><span className="bl-meta">{readMins(p.body)} min read</span></header>
    {p.image && <img className="bl-hero" src={postImage(p.image)} alt={p.alt} />}<Article text={p.body} /></article>);

/** The picture an admin picks, cut to the blog's shape (16:9) and shrunk. */
async function shape(f: File): Promise<Blob> {
  const b = await createImageBitmap(f); const c = document.createElement("canvas"); c.width = 1200; c.height = 675;
  const s = Math.max(1200 / b.width, 675 / b.height); const w = b.width * s, h = b.height * s; const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, 1200, 675); x.drawImage(b, (1200 - w) / 2, (675 - h) / 2, w, h);
  return new Promise((ok, no) => c.toBlob((o) => (o ? ok(o) : no(new Error("Couldn't read that picture."))), "image/jpeg", 0.85));
}
function Form({ old, me, token, touch, save, close }: { old?: Post; me: string; token: string; touch: () => void; save: (p: object) => Promise<void>; close: () => void }) {
  const [d, setD] = useState(() => old ? { ...old, publish_at: local(old.publish_at) } : { title: "", author: me, description: "", body: "", image: "", alt: "", topic: TOPICS[0], status: "draft" as Post["status"], publish_at: local(new Date(Date.now() + 86400_000).toISOString()) });
  const [busy, setBusy] = useState(""); const [err, setErr] = useState("");
  const set = (x: Partial<typeof d>) => { touch(); setD((v) => ({ ...v, ...x })); };
  const pic = async (f?: File) => { if (!f) return; setBusy("pic"); setErr(""); try { set({ image: await putPicture(await shape(f), token) }); } catch (e) { setErr((e as Error).message || "Couldn't read that picture."); } finally { setBusy(""); } };
  const go = async (e: React.FormEvent) => { e.preventDefault(); setBusy("save"); setErr(""); try { await save({ ...d, publish_at: new Date(d.publish_at).toISOString() }); } catch (x) { setErr((x as Error).message); setBusy(""); } };
  return (
    <form className="em-make form" onSubmit={go}>
      <header className="em-top"><button type="button" className="em-x" aria-label="Close" disabled={!!busy} onClick={close}>{CROSS}</button><div><b>{old ? "Edit article" : "New article"}</b></div><button className="btn btn-primary btn-sm" disabled={!!busy}>{busy === "save" ? "Saving…" : "Save"}</button></header>
      <div className="ab-read ab-side"><Read p={d} /></div>
      <div className="em-form">
        {err && <p className="nf-note bad em-note" role="alert">{err}</p>}
        <div className="field"><label htmlFor="ab-t">Title</label><textarea id="ab-t" className="input" rows={2} maxLength={140} required value={d.title} onChange={(e) => set({ title: e.target.value.replace(/\n/g, " ") })} /></div>
        <div className="field"><label htmlFor="ab-d">One-line summary (Google and shared links show this)</label><textarea id="ab-d" className="input" rows={3} maxLength={220} value={d.description} onChange={(e) => set({ description: e.target.value })} /></div>
        <div className="em-two"><div className="field"><label htmlFor="ab-s">Status</label><div className="select"><select id="ab-s" className="input" value={d.status} onChange={(e) => set({ status: e.target.value as Post["status"] })}><option value="on">Goes live on its date</option><option value="draft">Draft, stays hidden</option></select></div></div>
          <div className="field"><label htmlFor="ab-c">Topic</label><div className="select"><select id="ab-c" className="input" value={d.topic} onChange={(e) => set({ topic: e.target.value })}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></div></div></div>
        <div className="field"><label htmlFor="ab-by">Written by</label><input id="ab-by" className="input" maxLength={60} required value={d.author} onChange={(e) => set({ author: e.target.value })} /></div>
        <div className="field"><label htmlFor="ab-w">Day and time</label><input id="ab-w" type="datetime-local" className="input" required value={d.publish_at} onChange={(e) => set({ publish_at: e.target.value })} /></div>
        <div className="field"><label htmlFor="ab-p">Picture{busy === "pic" ? " · uploading…" : ""}</label><input id="ab-p" type="file" accept="image/*" disabled={!!busy} onChange={(e) => { void pic(e.target.files?.[0]); e.target.value = ""; }} /></div>
        <div className="field"><label htmlFor="ab-a">What the picture shows (for people who can&apos;t see it)</label><input id="ab-a" className="input" maxLength={200} value={d.alt} onChange={(e) => set({ alt: e.target.value })} /></div>
        <div className="field"><label htmlFor="ab-b">Article</label><textarea id="ab-b" className="input ab-body" rows={18} maxLength={40_000} value={d.body} onChange={(e) => set({ body: e.target.value })} />
          <p className="hint">## makes a heading, - a list, **bold**, and [words](https://link) a link.</p></div>
      </div>
    </form>
  );
}
