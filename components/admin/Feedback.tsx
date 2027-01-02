"use client";
// Students' feedback, as work to do: what went wrong (open the paper, reply, mark done), kind words (put them on the
// home page, only where the student agreed), and crashes their browsers reported. Owner and admins only (the APIs check).
import { useEffect, useState } from "react";
import { PAPER_WHY, STAR_BAD, STAR_GOOD } from "@/lib/feedbackTable";
import { authHeader } from "../feedbackSend";
import { Star } from "../AskRating";
import "./feedback.css";

type F = { id: number; kind: "paper" | "star"; paper_id: string | null; score: number; reason: string | null; note: string | null; at: string; pub: number | null; done: number | null; name: string | null; email: string | null; subject?: string | null; year?: number | null; body?: string | null };
type D = { counts: { kind: string; score: number; n: number; said: number }[]; todo: F[]; words: F[] };
type E = { message: string; path: string; n: number; last_at: string; ua: string };
const WHY: Record<string, string> = { ...PAPER_WHY, ...STAR_GOOD, ...STAR_BAD };
const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const Stars = ({ n }: { n: number }) => <span className="fb-stars" role="img" aria-label={`${n} out of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} on={i <= n} size={16} />)}</span>;

export default function Feedback() {
  const [d, setD] = useState<D | null>(null); const [errs, setErrs] = useState<E[] | null>(null); const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<"todo" | "words" | "crashes">("todo");
  useEffect(() => {
    void authHeader().then((h) => {
      const get = (u: string) => fetch(u, { headers: h, cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(); return r.json(); });
      get("/api/feedback").then(setD).catch(() => setMsg("Couldn't load the feedback. Reload the page to try again."));
      get("/api/errors").then((j) => setErrs(j.list || [])).catch(() => setErrs([]));
    });
  }, []);
  const patch = async (f: F, b: { done?: boolean; show?: boolean }) => {
    setMsg("");
    const r = await fetch("/api/feedback", { method: "PATCH", headers: { "content-type": "application/json", ...(await authHeader()) }, body: JSON.stringify({ id: f.id, ...b }) }).catch(() => null);
    if (!r?.ok) { setMsg("That wasn't saved. Please try again."); return; }
    const up = (l: F[]) => l.map((x) => (x.id !== f.id ? x : { ...x, ...("done" in b ? { done: b.done ? 1 : null } : { pub: b.show ? 2 : 1 }) }));
    setD((v) => v && { ...v, todo: up(v.todo), words: up(v.words) }); dispatchEvent(new Event("rw:inbox"));
  };
  if (!d) return <div className="panel"><p className="hint">{msg || "Loading…"}</p></div>;
  const n = (kind: string, s: number) => d.counts.find((c) => c.kind === kind && c.score === s)?.n || 0;
  const by = [5, 4, 3, 2, 1].map((s) => [s, n("star", s)] as const), all = by.reduce((a, [, c]) => a + c, 0), up = n("paper", 1), down = n("paper", -1);
  const lows = d.counts.filter((c) => c.kind === "star" && c.score < 4), low = lows.reduce((a, c) => a + c.n, 0), said = lows.reduce((a, c) => a + c.said, 0);
  const open = d.todo.filter((f) => !f.done), shown = d.words.filter((f) => f.pub === 2).length;
  const reply = (f: F) => f.email && <a className="btn btn-sm btn-ghost" href={`mailto:${f.email}?subject=${encodeURIComponent("Your feedback on Rewind")}`}>Reply</a>;
  const list = tab === "todo" ? d.todo : d.words;
  return (
    <div className="fb">
      <div className="panel fb-top">
        <div><b className="fb-big">{all ? (by.reduce((a, [s, c]) => a + s * c, 0) / all).toFixed(1) : "–"}</b><small>{all ? `average of ${all} rating${all === 1 ? "" : "s"}` : "No star ratings yet"}</small></div>
        <ul className="fb-bars" aria-label="Ratings by stars">{by.map(([s, c]) => <li key={s}><span>{s}</span><i><u style={{ width: `${all ? (c / all) * 100 : 0}%` }} /></i><span>{c}</span></li>)}</ul>
        <div><b className="fb-big">{up + down ? `${Math.round((up / (up + down)) * 100)}%` : "–"}</b><small>right paper, from {up + down} downloads checked</small></div>
      </div>
      <div className="seg2" role="tablist" aria-label="Feedback">{([["todo", "To fix", open.length], ["words", "Kind words", d.words.length], ["crashes", "Crashes", errs?.length]] as const).map(([k, l, c]) =>
        <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}{c ? <em>{c}</em> : null}</button>)}</div>
      {msg && <p className="msg err" role="alert">{msg}</p>}
      {tab === "todo" && low > 0 && <p className="hint" style={{ margin: 0 }}>{said} of {low} ratings of 1 to 3 stars said why.</p>}
      {tab === "words" && <p className="hint" style={{ margin: 0 }}>{shown ? `${shown} on the home page now (it shows the latest 6).` : "Pick the words to show on the home page."} Only students who agreed can be shown.</p>}
      {tab !== "crashes" ? (!list.length ? <div className="panel"><p className="hint">{tab === "todo" ? "Nothing to fix. Low ratings and paper problems come here." : "None yet. New ratings of 4 and 5 stars come here."}</p></div> : list.map((f) => (
        <div key={f.id} className={`panel fb-item${f.done ? " done" : ""}`}>
          <div className="fb-head">{f.kind === "star" ? <Stars n={f.score} /> : <b>{[f.body, f.subject, f.year].filter(Boolean).join(" · ") || "A paper"}</b>}<small>{f.name || "Not signed in"} · {when(f.at)}</small></div>
          {f.reason && <span className="fb-whys">{f.reason.split(",").map((r) => <span key={r} className="fb-why">{WHY[r] || r}</span>)}</span>}
          {f.note && <p>{f.note}</p>}
          <div className="fb-acts">
            {f.paper_id && <a className="btn btn-sm" href={`/paper/${f.paper_id}`} target="_blank" rel="noopener">Open the paper</a>}
            {tab === "todo" ? <><button type="button" className="btn btn-sm" onClick={() => patch(f, { done: !f.done })}>{f.done ? "Not done yet" : "Mark as done"}</button>{reply(f)}</>
              : f.pub && f.note ? <button type="button" className={`btn btn-sm${f.pub === 2 ? "" : " btn-primary"}`} onClick={() => patch(f, { show: f.pub !== 2 })}>{f.pub === 2 ? "Take off the home page" : "Show on the home page"}</button> : f.note && <small>Private: the student didn&apos;t agree to share it</small>}
          </div>
        </div>)))
        : errs === null ? <p className="hint">Loading…</p> : <div className="panel">{!errs.length ? <p className="hint">None reported.</p> : <ul className="ac-list">{errs.map((e, i) => <li key={i}><div><b>{e.message}</b><small>{e.n}× · last on {e.path} · {when(e.last_at)}</small></div></li>)}</ul>}</div>}
    </div>
  );
}
