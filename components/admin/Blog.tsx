"use client";
// Admin → Blog: every article by what happens to it next (waiting for you, going out, drafts, live, deleted) with its
// readers. Tap one to open it in the writing board (BlogBoard). A writer sees only their own.
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { client } from "@/lib/authClient";
import { isLive, postImage, type Post } from "@/lib/blogPost";
import type { Counts, Work } from "@/lib/blog";
import type { Comment } from "@/lib/commentRule";
import type { Call } from "./BlogBoard";
import { fmtDateTime } from "./shared";
import "./emails.css";
import "../blog/blog.css";
import "./blog.css";

const Board = dynamic(() => import("./BlogBoard"), { ssr: false, loading: () => <p className="hint bb-page">Opening…</p> });
type Data = { full: boolean; list: Post[]; work: Record<string, Work>; counts: (Counts & { slug: string; day: string })[]; comments: (Comment & { slug: string; title: string })[] };
const N = (n: number) => n.toLocaleString("en-IN");
const when = (p: Post) => p.status === "gone" ? "Deleted" : p.status === "draft" ? `Draft, last changed ${fmtDateTime(p.updated_at)}` : `${isLive(p) ? "Live since" : "Goes live"} ${fmtDateTime(p.publish_at)}`;

export default function Blog() {
  const [token, setToken] = useState(""); const [me, setMe] = useState({ id: "", name: "" }); const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState<string | null>(null); // the article in the board, or "new"
  const [busy, setBusy] = useState(false); const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null); const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { client.auth.getSession().then(({ data: s }) => { const u = s.session?.user; setMe({ id: u?.id || "", name: u?.user_metadata.full_name || "" }); setToken(s.session?.access_token || ""); }); }, []);
  const call = useCallback(async (body?: object) => {
    const t = (await client.auth.getSession()).data.session?.access_token || token; // a long evening of writing outlives one token
    const r = await fetch("/api/admin/blog", { method: body ? "POST" : "GET", cache: "no-store", headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, ...(body ? { body: JSON.stringify(body) } : {}) }).catch(() => { throw new Error("No internet. Your words are still here; saving again shortly."); });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || `Failed (${r.status})`), { status: r.status }); if (j.list) setData(j); return j;
  }, [token]);
  const load = useCallback(() => { call().then(() => dispatchEvent(new Event("rw:inbox"))).catch((e) => setNote({ ok: false, text: (e as Error).message })); }, [call]);
  useEffect(() => { if (token) load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const d = box.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);

  const list = data?.list || []; const cur = list.find((p) => p.slug === open); const full = !!data?.full;
  const start = useRef<{ p?: Post; w?: Work }>({}); // as it was when opened: the board keeps its own copy while it saves
  const show = (p?: Post) => { setNote(null); start.current = { p, w: p && data?.work[p.slug] }; setOpen(p?.slug || "new"); };
  const done = (said?: string) => { setOpen(null); if (said) setNote({ ok: true, text: said }); load(); };
  const comment = async (action: string, id: string) => { setBusy(true); setNote(null); try { await call({ action, id }); dispatchEvent(new Event("rw:inbox")); } catch (e) { setNote({ ok: false, text: (e as Error).message }); } finally { setBusy(false); } };
  const ever = useMemo(() => Object.fromEntries((data?.counts || []).filter((c) => c.day === "all").map((c) => [c.slug, c])), [data]);
  const talk = data?.comments || []; const said = (slug: string) => talk.filter((c) => c.slug === slug).length;
  const ready = (p: Post) => p.status === "draft" && !!p.ready;
  const groups: [string, Post[]][] = [[full ? "Ready for you" : "With the admin", list.filter(ready)], ["Going out", list.filter((p) => p.status === "on" && !isLive(p)).reverse()], ["Drafts", list.filter((p) => p.status === "draft" && !p.ready).sort((a, b) => b.updated_at.localeCompare(a.updated_at))], ["Live", list.filter((p) => isLive(p))], ["Deleted", list.filter((p) => p.status === "gone")]];

  return (
    <div className="ab">
      <button type="button" className="btn btn-primary" onClick={() => show()}>Write an article</button>
      {!open && note && <p className={`nf-note em-note ${note.ok ? "ok" : "bad"}`} role="status">{note.text}</p>}
      {data && <Month counts={data.counts} />}
      {!data ? !note && <p className="hint">Loading…</p> : groups.map(([name, posts]) => posts.length > 0 && (
        <section key={name}><h2>{name} <span>{posts.length}</span></h2>
          <ul>{posts.map((p) => { const c = ever[p.slug]; return <li key={p.slug}><button type="button" onClick={() => show(p)}>
            {p.image ? <img src={postImage(p.image)} alt="" loading="lazy" /> : <i aria-hidden="true" />}
            <span><b>{p.title || "Untitled"}</b><small>{when(p)}{full && p.author !== me.name ? ` · ${p.author}` : ""}{data.work[p.slug] ? " · has changes not out yet" : ""}</small>
              {isLive(p) && <small className="ab-n">{c ? `${N(c.views)} views · ${N(c.reads)} read it · ${N(c.claps)} claps · ${N(c.shares)} shares` : "No readers counted yet"}{full ? ` · ${N(said(p.slug))} comments` : ""}</small>}</span></button></li>; })}</ul></section>))}
      {talk.length > 0 && <section><h2>Comments <span>{talk.length}</span></h2>
        <ul>{talk.map((c) => <li key={c.id} className="ab-c"><p><b>{c.name}</b> on <a href={`/blog/${c.slug}#comments`} target="_blank" rel="noreferrer">{c.title}</a> · {fmtDateTime(c.at)}{c.held && <em>Waiting for you</em>}</p><p>{c.body}</p>
          <div>{c.held && <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => void comment("comment-pass", c.id)}>Show it</button>}<button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => { if (window.confirm("Delete this comment and the replies under it?")) void comment("comment-drop", c.id); }}>Delete</button></div></li>)}</ul></section>}
      {data && !list.length && <p className="hint">{full ? "No articles yet." : "Nothing here yet. Write your first article, then send it to the admin to put out."}</p>}

      <dialog ref={box} className="em-box bb-box" aria-label={cur?.title || "New article"} onClose={() => setOpen(null)} onCancel={(e) => { e.preventDefault(); box.current?.querySelector<HTMLButtonElement>(".bb-top .em-x")?.click(); }}>
        {open && data && <Board key={open} start={start.current.p} work={start.current.w} full={full} me={me.id} name={list.find((p) => p.author_id === me.id)?.author || me.name} token={token} call={call as Call} done={done} />}
      </dialog>
    </div>
  );
}

/** The last 30 days: how many opened an article and how many stayed to read. */
function Month({ counts }: { counts: Data["counts"] }) {
  const days = useMemo(() => { const by = new Map<string, { views: number; reads: number; claps: number; shares: number }>(); for (const c of counts) if (c.day !== "all") { const d = by.get(c.day) || { views: 0, reads: 0, claps: 0, shares: 0 }; d.views += c.views; d.reads += c.reads; d.claps += c.claps; d.shares += c.shares; by.set(c.day, d); }
    return Array.from({ length: 30 }, (_, i) => { const day = new Date(Date.now() + 330 * 60_000 - (29 - i) * 86400_000).toISOString().slice(0, 10); return { day, ...(by.get(day) || { views: 0, reads: 0, claps: 0, shares: 0 }) }; }); }, [counts]);
  const sum = (k: "views" | "reads" | "claps" | "shares") => days.reduce((n, d) => n + d[k], 0); const top = Math.max(1, ...days.map((d) => d.views)); const views = sum("views"); if (!views) return null;
  return (
    <section className="ab-month"><h2>Last 30 days</h2><dl>{([["Views", views], ["Read it", sum("reads")], ["Claps", sum("claps")], ["Shares", sum("shares")]] as const).map(([l, n]) => <div key={l}><dt>{l}</dt><dd>{N(n)}</dd></div>)}</dl>
      <div className="ab-days" role="img" aria-label={`Views a day: ${days.filter((d) => d.views).map((d) => `${d.day} ${d.views}`).join(", ")}`}>{days.map((d) => <i key={d.day} title={`${new Date(d.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}: ${N(d.views)} views, ${N(d.reads)} read it`} style={{ height: `${Math.max(d.views ? 6 : 2, (d.views / top) * 100)}%` }} />)}</div>
      <p className="hint">A view is someone opening an article. “Read it” means they stayed 30 seconds or more.</p></section>
  );
}
