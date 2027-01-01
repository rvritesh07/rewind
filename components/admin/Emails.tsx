"use client";
// Admin → Emails: the marketing emails as a feed of posters, in the order they go out (lib/mailFeed). The big one is the
// next; ones with a day of their own (New Year) sit first, in a strip above. Tap one to see the real email, then test it, send it to everyone, make it next, edit or delete it;
// + hands you a new one, already written.
import { useCallback, useEffect, useRef, useState } from "react";
import { client } from "@/lib/authClient";
import { renderEmail, weekly } from "@/lib/emailTemplates";
import type { Weekly } from "@/lib/voice";
import { drawPoster, ownPoster, STYLES, toJpeg, type Look } from "./posterDraw";
import { IDEAS } from "./mailIdeas";
import { putPicture } from "./shared";
import "./emails.css";

type Item = Weekly & { day: string; when?: string; last: string | null; to: number };
type Feed = { list: Item[]; dated: Item[]; gone: Weekly[] };
type Sent = { sent?: number; left?: number; outcomes?: Record<string, number>; error?: string };
const date = (d: string, long = false) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: long ? "long" : undefined, day: "numeric", month: "short", timeZone: "UTC" });
const PLUS = <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
const CROSS = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;

/** What the email looks like small: its poster, or its first bubbles when it is a plain message. */
/** Its day, or why it hasn't one yet: its season, or it has been sent and rests. */
const whenOf = (m: Item, long = false) => (m.day ? date(m.day, long) : m.when || (m.last ? `Sent ${date(m.last)}` : "Later"));
const time = (m: Weekly) => (m.on ? "8:30 am" : "5:30 pm");
const Thumb = ({ w }: { w: Weekly }) => w.poster?.head ? <span className="em-drawn" style={{ background: w.poster.bg, color: w.poster.ink }}><img src={w.poster.src} alt="" loading="lazy" /><b>{w.poster.head}</b></span> : w.poster ? <img src={w.poster.src} alt="" loading="lazy" style={{ background: w.poster.bg }} />
  : <span className="em-chat" aria-hidden="true">{w.lines.slice(0, 3).map((l, i) => <i key={i}>{l}</i>)}</span>;
/** The real email, in a box where nothing in it can run. */
const Preview = ({ w }: { w: Weekly }) => <iframe className="em-frame" title="The email" sandbox="" srcDoc={renderEmail(weekly(w, { name: "Ritesh" }), "")} />;

export default function Emails() {
  const [token, setToken] = useState(""); const [feed, setFeed] = useState<Feed | null>(null);
  const [open, setOpen] = useState<string | null>(null); // an email's id, or "new"
  const [edit, setEdit] = useState(false); // the open one is being changed
  const [busy, setBusy] = useState(""); const [note, setNote] = useState<{ ok: boolean; text: string; undo?: string } | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { client.auth.getSession().then(({ data }) => setToken(data.session?.access_token || "")); }, []);
  const call = useCallback(async (body?: object) => {
    const r = await fetch("/api/admin/mails", { method: body ? "POST" : "GET", cache: "no-store", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Failed (${r.status})`); return j;
  }, [token]);
  useEffect(() => { if (token) call().then(setFeed).catch((e) => setNote({ ok: false, text: (e as Error).message })); }, [token, call]);
  useEffect(() => { const d = box.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);

  const show = (id: string) => { setNote(null); setEdit(false); setOpen(id); };
  const run = async (what: string, fn: () => Promise<void>) => { setBusy(what); setNote(null); try { await fn(); } catch (e) { setNote({ ok: false, text: (e as Error).message }); } finally { setBusy(""); } };
  const queue = feed?.list || [], list = [...(feed?.dated || []), ...queue], i = list.findIndex((m) => m.id === open), cur = list[i];
  const remove = (m: Item) => run("delete", async () => { setFeed(await call({ action: "delete", id: m.id })); setOpen(null); setNote({ ok: true, text: `Deleted “${m.subject}”.`, undo: m.id }); });
  const restore = (id: string) => run("restore", async () => { setFeed(await call({ action: "restore", id })); });
  const next = (m: Item) => run("next", async () => { const f: Feed = await call({ action: "next", id: m.id }); setFeed(f); setNote({ ok: true, text: `This one goes out on ${date(f.list[0].day, true)} at 5:30 pm.` }); });
  const test = (m: Item) => run("test", async () => {
    const r: Sent = await call({ action: "test", id: m.id }); const why = r.error || Object.keys(r.outcomes || {})[0];
    setNote(r.sent ? { ok: true, text: "Sent to your own email. Check Promotions and Spam too." } : { ok: false, text: why === "opted-out" ? "Your own address is unsubscribed." : why === "suppressed" ? "Your address is blocked by the mail service (an earlier bounce or spam report)." : `Not sent: ${why}` });
  });
  const send = (m: Item) => run("send", async () => {
    if (!window.confirm(`Email “${m.subject}” to ${m.to} account${m.to === 1 ? "" : "s"}? This can't be undone.`)) return;
    const r: Sent = await call({ action: "send", id: m.id }); await call().then(setFeed).catch(() => {});
    const bad = [r.error, ...Object.entries(r.outcomes || {}).filter(([k]) => k !== "sent" && k !== r.error).map(([k, v]) => `${v} × ${k}`)].filter(Boolean).join(", ");
    setNote({ ok: !bad, text: `Emailed ${r.sent ?? 0} of ${m.to} accounts.${r.left ? ` Today's limit is reached; the other ${r.left} go out on their own, from the next ${time(m)}.` : ""}${bad ? ` Not sent: ${bad}.` : ""}` });
  });
  const said = note && <p className={`nf-note em-note ${note.ok ? "ok" : "bad"}`} role="status"><span>{note.text}</span>{note.undo && <button type="button" onClick={() => void restore(note.undo!)}>Undo</button>}</p>;

  return (
    <div className="em">
      {!open && said}
      {!!feed?.dated.length && <div className="em-dated">{feed.dated.map((m) => <button key={m.id} type="button" onClick={() => show(m.id)}><span className="em-tile"><Thumb w={m} /></span><span><b>{m.subject}</b>{date(m.day, true)}, {time(m)}, by itself</span></button>)}</div>}
      {!feed ? <div className="em-grid" aria-busy="true">{Array.from({ length: 9 }, (_, k) => <span key={k} className="em-tile skl" />)}</div> : (
        <div className="em-grid">
          {queue.map((m, k) => (
            <button key={m.id} type="button" className="em-tile" style={{ order: k ? k + 1 : 0 }} onClick={() => show(m.id)} aria-label={`${m.subject}, ${whenOf(m, true)}`}>
              <Thumb w={m} /><span className="em-when">{k ? whenOf(m) : `${date(m.day, true)}, 5:30 pm`}</span>
            </button>))}
          <button type="button" className="em-tile em-new" style={{ order: 1 }} onClick={() => show("new")}>{PLUS}<b>New email</b></button>
        </div>)}
      {feed && !queue.length && <p className="hint">Every email is deleted, so nothing goes out on Sundays and Wednesdays. Bring one back below, or make a new one.</p>}
      {!!feed?.gone.length && <details className="em-gone"><summary>Deleted ({feed.gone.length})</summary>
        <div className="em-grid">{feed.gone.map((m) => <button key={m.id} type="button" className="em-tile" disabled={!!busy} onClick={() => void restore(m.id)} aria-label={`Bring back ${m.subject}`}><Thumb w={m} /><span className="em-when">Bring back</span></button>)}</div></details>}

      <dialog ref={box} className="em-box" aria-label={open === "new" ? "New email" : cur?.subject} onClose={() => setOpen(null)} onCancel={(e) => { if (busy === "send" || busy === "save") e.preventDefault(); }}>
        {open === "new" && <Make used={[...list, ...(feed?.gone || [])].map((m) => m.subject)} token={token} close={() => setOpen(null)} save={async (mail) => { setFeed(await call({ action: "new", mail })); setOpen(null); setNote({ ok: true, text: "Kept. It's in the feed now." }); }} />}
        {cur && edit && <Make key={cur.id} old={cur} used={[]} token={token} close={() => setEdit(false)} save={async (mail) => { setFeed(await call({ action: "edit", id: cur.id, mail })); setEdit(false); setNote({ ok: true, text: "Saved." }); }} />}
        {cur && !edit && <>
          <header className="em-top"><button type="button" className="em-x" aria-label="Close" disabled={busy === "send"} onClick={() => setOpen(null)}>{CROSS}</button>
            <div><b>{cur.subject}</b><span>{whenOf(cur, true)}{cur.day ? `, ${time(cur)}` : ""}{cur.day && cur.when ? ` · ${cur.when}` : ""}{cur.auto ? " · written by Rewind" : ""}{cur.day && cur.last ? ` · last sent ${date(cur.last)}` : ""}</span></div>
            <button type="button" className="em-x" aria-label="Previous email" disabled={i < 1 || !!busy} onClick={() => show(list[i - 1].id)}>‹</button><button type="button" className="em-x" aria-label="Next email" disabled={i >= list.length - 1 || !!busy} onClick={() => show(list[i + 1].id)}>›</button></header>
          <Preview w={cur} />
          <footer className="em-acts">
            {said}
            <button type="button" className="btn btn-primary" disabled={!!busy || !cur.to} onClick={() => void send(cur)}>{busy === "send" ? "Sending…" : cur.to ? `Email ${cur.to} now` : "Everyone was emailed today"}</button>
            <button type="button" className="btn" disabled={!!busy} onClick={() => void test(cur)}>{busy === "test" ? "Sending…" : "Test on me"}</button>
            <button type="button" className="btn" disabled={!!busy || !!cur.on || cur.id === queue[0]?.id} onClick={() => void next(cur)}>{cur.on ? "Has its own day" : cur.id === queue[0]?.id ? "Next up" : "Make next"}</button>
            <button type="button" className="btn" disabled={!!busy} onClick={() => { setNote(null); setEdit(true); }}>Edit</button>
            <button type="button" className="btn btn-danger" disabled={!!busy} onClick={() => void remove(cur)}>Delete</button>
          </footer></>}
      </dialog>
    </div>
  );
}

const PAGES: [string, string][] = [["/papers", "All papers"], ["/", "Home"], ["/upload", "Upload"], ["/request", "Request a paper"], ["/leaderboard", "Leaderboard"], ["/plus", "Rewind Plus"]];
/** A new email, already written (mailIdeas), to keep, swap or edit; or, with `old`, the form to change one that exists. */
function Make({ old, used, token, save, close }: { old?: Weekly; used: string[]; token: string; save: (mail: object) => Promise<void>; close: () => void }) {
  const [seen, setSeen] = useState<string[]>([]);
  const idea = (skip: string[]) => { // one not in the feed and not shown yet; once they run out, any other one
    const left = IDEAS.filter((x) => !used.includes(x.subject) && !skip.includes(x.subject)), from = left.length ? left : IDEAS.filter((x) => x.subject !== skip[skip.length - 1]);
    return { ...from[Math.floor(Math.random() * from.length)], path: "/papers" };
  };
  const [d, setD] = useState(() => old ? { style: "", big: "", small: "", ...old.draw, subject: old.subject, line: old.lines.map((l, k) => (k || old.made ? l : l.charAt(0).toUpperCase() + l.slice(1))).join("\n"), cta: old.cta, path: old.path, head: old.poster?.head || "" } : { ...idea([]), head: "" });
  const [form, setForm] = useState(!!old); // the words and buttons on show, or just the email
  const [same, setSame] = useState(!!old); // an edited email keeps its picture until something about it changes
  const [own, setOwn] = useState<{ canvas: HTMLCanvasElement; look: Look; src: string } | null>(null);
  const [src, setSrc] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const set = (x: Partial<typeof d>) => { setD((v) => ({ ...v, ...x })); if ("big" in x || "small" in x || "style" in x) { setSame(false); setOwn(null); } };
  const { style, big, small } = d, list = isList(style);
  useEffect(() => { // the poster is redrawn a moment after the typing stops
    if (same || own) return;
    let on = true; const t = setTimeout(() => drawPoster(style, big, small, 0.5).then((c) => { if (on) setSrc(c.toDataURL("image/jpeg", 0.8)); }).catch(() => {}), 120);
    return () => { on = false; clearTimeout(t); };
  }, [style, big, small, own, same]);
  const look = own ? own.look : (STYLES.find((s) => s.id === style) || STYLES[0]).look;
  const lines = d.line.split("\n").filter((l) => l.trim()), pic = own ? own.src : src;
  const w: Weekly = { id: "new", made: true, subject: d.subject, preheader: "", lines: lines.length ? lines : [" "], cta: d.cta || " ", path: d.path, poster: same ? old!.poster?.head ? { ...old!.poster, head: d.head || old!.poster.head } : old!.poster : pic ? { src: pic, alt: "", ...look } : null };
  const add = async (f?: File) => { if (!f) return; setErr(""); try { const o = await ownPoster(f); setOwn({ ...o, src: o.canvas.toDataURL("image/jpeg", 0.8) }); setSame(false); } catch (e) { setErr((e as Error).message || "Couldn't read that picture."); } };
  const pickStyle = (id: string) => set({ style: id, big: big || d.subject.slice(0, 90), small: isList(id) && !small.includes("\n") ? IDEAS.find((x) => x.style === id)!.small : small });
  const keep = async (e?: React.FormEvent) => {
    e?.preventDefault(); if (busy) return; setBusy(true); setErr("");
    try {
      const words = [big, small].map((x) => x.replace(/(^|\n)x\s/gi, "$1").replace(/\s*\n\s*/g, ", ").trim()).filter(Boolean).join(" ");
      const picture = same ? {} : { pic: await putPicture(await toJpeg(own ? own.canvas : await drawPoster(style, big, small)), token), alt: own ? d.subject : words, ...look, ...(own ? {} : { draw: { style, big, small } }) };
      await save({ subject: d.subject, line: d.line, cta: d.cta, path: d.path, head: d.head, ...picture });
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  const another = () => { const s = [...seen, d.subject]; setSeen(s); setErr(""); setSrc(""); setD({ ...idea(s), head: "" }); };
  const bad = err && <p className="nf-note bad em-note" role="alert">{err}</p>;
  return (
    <form className={`em-make${form ? " form" : ""}`} onSubmit={keep}>
      <header className="em-top"><button type="button" className="em-x" aria-label="Close" disabled={busy} onClick={close}>{CROSS}</button><div><b>{d.subject || "No subject"}</b></div>{form && <button className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving…" : old ? "Save" : "Keep it"}</button>}</header>
      {same || pic ? <Preview w={w} /> : <span className="em-frame skl" />}
      {!form ? <footer className="em-acts">{bad}
        <button className="btn btn-primary" disabled={busy || !pic}>{busy ? "Saving…" : "Keep it"}</button>
        <button type="button" className="btn" disabled={busy} onClick={another}>Another one</button><button type="button" className="btn" disabled={busy} onClick={() => setForm(true)}>Edit</button></footer>
      : <div className="em-form">{bad}
        <div className="em-styles" role="group" aria-label="Poster style">
          {old && <button type="button" aria-pressed={same} onClick={() => { setSame(true); setOwn(null); setD((v) => ({ ...v, style: "", big: "", small: "", ...old.draw })); }}>As it is</button>}
          <label className={own ? "on" : ""}>My picture<input type="file" accept="image/*" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ""; }} /></label>
          {STYLES.map((s) => <button key={s.id} type="button" aria-pressed={!own && !same && style === s.id} style={{ background: s.look.bg, color: s.look.ink }} onClick={() => pickStyle(s.id)}>{s.name}</button>)}
        </div>
        {!own && style && <><div className="field"><label htmlFor="em-big">Big words</label><textarea id="em-big" className="input" rows={2} maxLength={90} required value={big} onChange={(e) => set({ big: e.target.value })} /></div>
          <div className="field"><label htmlFor="em-small">{LIST_HINT[style] || "Small words"}</label><textarea id="em-small" className="input" rows={list ? 4 : 2} maxLength={240} value={small} onChange={(e) => set({ small: e.target.value })} /></div></>}
        {same && old?.poster?.head && <div className="field"><label htmlFor="em-head">Headline</label><textarea id="em-head" className="input" rows={2} maxLength={120} required value={d.head} onChange={(e) => set({ head: e.target.value })} /></div>}
        <div className="field"><label htmlFor="em-sub">Subject</label><input id="em-sub" className="input" maxLength={80} required value={d.subject} onChange={(e) => set({ subject: e.target.value })} /></div>
        <div className="field"><label htmlFor="em-line">{w.poster ? "Line under the poster" : "Messages, one per line"}</label><textarea id="em-line" className="input" rows={w.poster ? 2 : 4} maxLength={500} required value={d.line} onChange={(e) => set({ line: e.target.value })} /></div>
        <div className="em-two"><div className="field"><label htmlFor="em-cta">Button</label><input id="em-cta" className="input" maxLength={30} required value={d.cta} onChange={(e) => set({ cta: e.target.value })} /></div>
          <div className="field"><label htmlFor="em-path">Opens</label><div className="select"><select id="em-path" className="input" value={d.path} onChange={(e) => set({ path: e.target.value })}>{PAGES.map(([p, l]) => <option key={p} value={p}>{l}</option>)}</select></div></div></div>
      </div>}
    </form>
  );
}
const LIST_HINT: Record<string, string> = { mcq: "Options, one per line (the last is circled)", search: "Suggestions, one per line (the last stands out)", pie: "Slices, one per line, each ending in a number", alarms: "Alarms, one per line: time, then words", todo: "Tasks, one per line (start with x to tick it)" };
const isList = (style: string) => style in LIST_HINT;
