"use client";
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { LbAvatar } from "@/components/LbPodium";
import { auth, type AuthUser } from "@/lib/authClient";
import { postDate } from "@/lib/blogPost";
import { COMMENT_MAX, shownName, type Comment } from "@/lib/commentRule";
import { authHeader } from "../feedbackSend";

const ago = (iso: string) => { const m = Math.floor((Date.now() - Date.parse(iso)) / 60_000); return m < 1 ? "Just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : m < 10_080 ? `${Math.floor(m / 1440)} d ago` : postDate(iso); };
const Face = ({ name, photo }: { name: string; photo: string | null }) => <LbAvatar sm r={{ rank: 0, name, avatar: photo, papers: 0, helped: 0, first_at: "", is_me: false }} />;

/** The comments under an article: read by everyone, written by students who are signed in. */
export default function Comments({ slug, first }: { slug: string; first: Comment[] }) {
  const [list, setList] = useState(first); const [user, setUser] = useState<AuthUser | null | undefined>(undefined); // undefined: not known yet
  const [to, setTo] = useState<string | null>(null); const [now, setNow] = useState(false); // times are written once the page runs, so they match this device
  useEffect(() => { setNow(true); const { data } = auth.onAuthStateChange((_e, s) => setUser(s?.user || null)); auth.getSession().then(({ data: d }) => setUser(d.session?.user || null)); return () => data.subscription.unsubscribe(); }, []);
  const uid = user?.id;
  useEffect(() => { if (!uid) return; // your own comments: which ones you can delete, and the ones still being checked
    authHeader().then((h) => fetch(`/api/blog/comments?slug=${slug}`, { headers: h, cache: "no-store" })).then((r) => (r.ok ? r.json() : null)).then((j) => j && setList(j.list)).catch(() => {}); }, [uid, slug]);
  const call = async (method: string, q: string, body?: object) => {
    const r = await fetch(`/api/blog/comments${q}`, { method, headers: { "content-type": "application/json", ...(await authHeader()) }, ...(body ? { body: JSON.stringify(body) } : {}) }).catch(() => null);
    const j = await r?.json().catch(() => null); if (!r?.ok) throw new Error(j?.error || "That didn't go through. Try again."); setList(j.list);
  };
  const send = async (body: string, parent: string | null) => { await call("POST", "", { slug, body, parent }); setTo(null); };
  const remove = (c: Comment) => { if (window.confirm("Delete your comment?")) void call("DELETE", `?id=${c.id}&slug=${slug}`).catch((e) => window.alert((e as Error).message)); };
  const one = (c: Comment, top: string) => (
    <div className="cm-one"><Face name={c.name} photo={c.photo} />
      <div><p className="cm-who"><b>{c.name}</b>{c.author && <em>Author</em>}<span>{c.held ? "Being checked, only you can see it" : now ? ago(c.at) : postDate(c.at)}</span></p>
        <p className="cm-body">{c.body}</p>
        <p className="cm-acts">{user && !c.held && <button type="button" onClick={() => setTo(to === c.id ? null : c.id)} aria-expanded={to === c.id}>Reply</button>}{c.mine && <button type="button" onClick={() => remove(c)}>Delete</button>}</p>
        {to === c.id && <Write user={user!} label={`Reply to ${c.name}`} button="Reply" send={(b) => send(b, top)} focus />}</div></div>);
  const tops = list.filter((c) => !c.parent), shown = list.filter((c) => !c.held).length;
  return (
    <section className="cm" id="comments" aria-labelledby="cm-h">
      <h2 id="cm-h">Comments{shown > 0 && <span>{shown}</span>}</h2>
      {user ? <Write user={user} label="Ask a question or share what works for you" button="Post" send={(b) => send(b, null)} />
        : <div className="cm-in"><p>Have a question, or something that worked for you?</p><Link className="rw-btn ink" href={`/account?mode=signin&next=${encodeURIComponent(`/blog/${slug}`)}`}>Sign in to comment</Link></div>}
      {tops.length > 0 && <ol className="cm-list">{tops.map((c) => <li key={c.id}>{one(c, c.id)}
        {list.some((r) => r.parent === c.id) && <ol>{list.filter((r) => r.parent === c.id).map((r) => <li key={r.id}>{one(r, c.id)}</li>)}</ol>}</li>)}</ol>}
    </section>
  );
}

function Write({ user, label, button, send, focus = false }: { user: AuthUser; label: string; button: string; send: (b: string) => Promise<void>; focus?: boolean }) {
  const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const go = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(""); try { await send(text); setText(""); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
  return (
    <form className="cm-write" onSubmit={go}>
      {!focus && <Face name={shownName(user.user_metadata.full_name || null)} photo={user.user_metadata.avatar_url || null} />}
      <div><textarea aria-label={label} placeholder={label} rows={focus ? 2 : 3} maxLength={COMMENT_MAX} autoFocus={focus} value={text} onChange={(e) => setText(e.target.value)} />
        {err && <p className="cm-err" role="alert">{err}</p>}
        {(focus || text.trim()) && <button className="rw-btn ink" disabled={busy || text.trim().length < 2}>{busy ? "Posting…" : button}</button>}</div>
    </form>
  );
}
