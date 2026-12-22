"use client";
// Admin → Emails: the weekly emails as a feed of posters, in the order they go out (lib/mailFeed). The big one is this
// Sunday's. Tap one to see the real email, then test it, send it to everyone, make it Sunday's or delete it; + makes one.
import { useCallback, useEffect, useRef, useState } from "react";
import { client } from "@/lib/authClient";
import { renderEmail, weekly } from "@/lib/emailTemplates";
import type { Weekly } from "@/lib/voice";
import { drawPoster, ownPoster, STYLES, toJpeg, type Look } from "./posterDraw";
import { putPicture } from "./shared";
import "./emails.css";

type Item = Weekly & { on: string; last: string | null };
type Feed = { list: Item[]; gone: Weekly[]; to: number };
type Sent = { sent?: number; outcomes?: Record<string, number>; more?: boolean; error?: string };
const date = (d: string, long = false) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: long ? "long" : undefined, day: "numeric", month: "short", timeZone: "UTC" });
const PLUS = <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
const CROSS = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;

/** What the email looks like small: its poster, or its first bubbles when it is a plain message. */
const Thumb = ({ w }: { w: Weekly }) => w.poster ? <img src={w.poster.src} alt="" loading="lazy" style={{ background: w.poster.bg }} />
  : <span className="em-chat" aria-hidden="true">{w.lines.slice(0, 3).map((l, i) => <i key={i}>{l}</i>)}</span>;
/** The real email, in a box where nothing in it can run. */
const Preview = ({ w }: { w: Weekly }) => <iframe className="em-frame" title="The email" sandbox="" srcDoc={renderEmail(weekly(w, { name: "Ritesh" }), "")} />;

export default function Emails() {
  const [token, setToken] = useState(""); const [feed, setFeed] = useState<Feed | null>(null);
  const [open, setOpen] = useState<string | null>(null); // an email's id, or "new"
  const [busy, setBusy] = useState(""); const [note, setNote] = useState<{ ok: boolean; text: string; undo?: string } | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { client.auth.getSession().then(({ data }) => setToken(data.session?.access_token || "")); }, []);
  const call = useCallback(async (body?: object) => {
    const r = await fetch("/api/admin/mails", { method: body ? "POST" : "GET", cache: "no-store", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Failed (${r.status})`); return j;
  }, [token]);
  useEffect(() => { if (token) call().then(setFeed).catch((e) => setNote({ ok: false, text: (e as Error).message })); }, [token, call]);
  useEffect(() => { const d = box.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);

  const show = (id: string) => { setNote(null); setOpen(id); };
  const run = async (what: string, fn: () => Promise<void>) => { setBusy(what); setNote(null); try { await fn(); } catch (e) { setNote({ ok: false, text: (e as Error).message }); } finally { setBusy(""); } };
  const list = feed?.list || [], i = list.findIndex((m) => m.id === open), cur = list[i];
  const remove = (m: Item) => run("delete", async () => { setFeed(await call({ action: "delete", id: m.id })); setOpen(null); setNote({ ok: true, text: `Deleted “${m.subject}”.`, undo: m.id }); });
  const restore = (id: string) => run("restore", async () => { setFeed(await call({ action: "restore", id })); });
  const next = (m: Item) => run("next", async () => { const f: Feed = await call({ action: "next", id: m.id }); setFeed(f); setNote({ ok: true, text: `This one goes out on ${date(f.list[0].on, true)} at 5:30 pm.` }); });
  const test = (m: Item) => run("test", async () => {
    const r: Sent = await call({ action: "test", id: m.id }); const why = r.error || Object.keys(r.outcomes || {})[0];
    setNote(r.sent ? { ok: true, text: "Sent to your own email. Check Promotions and Spam too." } : { ok: false, text: why === "opted-out" ? "Your own address is unsubscribed." : why === "suppressed" ? "Your address is blocked by the mail service (an earlier bounce or spam report)." : `Not sent: ${why}` });
  });
  const send = (m: Item) => run("send", async () => {
    const n = feed!.to;
    if (!window.confirm(`Email “${m.subject}” to ${n} account${n === 1 ? "" : "s"} now? This can't be undone.`)) return;
    let sent = 0, more = true; const why: Record<string, number> = {};
    try {
      while (more) {
        const r: Sent = await call({ action: "send", id: m.id }); sent += r.sent || 0;
        for (const [k, v] of Object.entries(r.outcomes || {})) if (k !== "sent") why[k] = (why[k] || 0) + v;
        if (r.error && !Object.keys(why).length) why[r.error] = 1;
        more = !!r.more && !r.error; if (more) setNote({ ok: true, text: `Sending… ${sent} of ${n}. Keep this open.` });
      }
    } catch (e) { why[(e as Error).message] = 1; }
    await call().then(setFeed).catch(() => {});
    const bad = Object.entries(why).map(([k, v]) => `${v} × ${k}`).join(", ");
    setNote({ ok: sent > 0 && !bad, text: `Emailed ${sent} of ${n} accounts.${bad ? ` Not sent: ${bad}. Send again to retry; nobody gets it twice.` : ""}` });
  });
  const said = note && <p className={`nf-note em-note ${note.ok ? "ok" : "bad"}`} role="status"><span>{note.text}</span>{note.undo && <button type="button" onClick={() => void restore(note.undo!)}>Undo</button>}</p>;

  return (
    <div className="em">
      {!open && said}
      {!feed ? <div className="em-grid" aria-busy="true">{Array.from({ length: 9 }, (_, k) => <span key={k} className="em-tile skl" />)}</div> : (
        <div className="em-grid">
          {list.map((m, k) => (
            <button key={m.id} type="button" className="em-tile" style={{ order: k ? k + 1 : 0 }} onClick={() => show(m.id)} aria-label={`${m.subject}, goes out ${date(m.on, true)}`}>
              <Thumb w={m} /><span className="em-when">{k ? date(m.on) : `${date(m.on, true)}, 5:30 pm`}</span>
            </button>))}
          <button type="button" className="em-tile em-new" style={{ order: 1 }} onClick={() => show("new")}>{PLUS}<b>New email</b></button>
        </div>)}
      {feed && !list.length && <p className="hint">Every email is deleted, so nothing goes out on Sundays. Bring one back below, or make a new one.</p>}
      {!!feed?.gone.length && <details className="em-gone"><summary>Deleted ({feed.gone.length})</summary>
        <div className="em-grid">{feed.gone.map((m) => <button key={m.id} type="button" className="em-tile" disabled={!!busy} onClick={() => void restore(m.id)} aria-label={`Bring back ${m.subject}`}><Thumb w={m} /><span className="em-when">Bring back</span></button>)}</div></details>}

      <dialog ref={box} className="em-box" aria-label={open === "new" ? "New email" : cur?.subject} onClose={() => setOpen(null)} onCancel={(e) => { if (busy === "send" || busy === "save") e.preventDefault(); }}>
        {open === "new" && <Compose token={token} save={(mail) => call({ action: "new", mail }).then((f) => { setFeed(f); setOpen(null); setNote({ ok: true, text: "Saved. It's in the feed; tap it to send it or change its turn." }); })} close={() => setOpen(null)} />}
        {cur && <>
          <header className="em-top"><button type="button" className="em-x" aria-label="Close" disabled={busy === "send"} onClick={() => setOpen(null)}>{CROSS}</button>
            <div><b>{cur.subject}</b><span>{date(cur.on, true)}, 5:30 pm{cur.last ? ` · last sent ${date(cur.last)}` : ""}</span></div>
            <button type="button" className="em-x" aria-label="Previous email" disabled={i < 1 || !!busy} onClick={() => show(list[i - 1].id)}>‹</button><button type="button" className="em-x" aria-label="Next email" disabled={i >= list.length - 1 || !!busy} onClick={() => show(list[i + 1].id)}>›</button></header>
          <Preview w={cur} />
          <footer className="em-acts">
            {said}
            <button type="button" className="btn btn-primary" disabled={!!busy || !feed!.to} onClick={() => void send(cur)}>{busy === "send" ? "Sending…" : feed!.to ? `Email all ${feed!.to} now` : "Everyone was emailed today"}</button>
            <button type="button" className="btn" disabled={!!busy} onClick={() => void test(cur)}>{busy === "test" ? "Sending…" : "Test on me"}</button>
            <button type="button" className="btn" disabled={!!busy || i === 0} onClick={() => void next(cur)}>{i === 0 ? "Next up" : "Make next"}</button>
            <button type="button" className="btn btn-danger" disabled={!!busy} onClick={() => void remove(cur)}>Delete</button>
          </footer></>}
      </dialog>
    </div>
  );
}

const PAGES: [string, string][] = [["/papers", "All papers"], ["/", "Home"], ["/upload", "Upload"], ["/request", "Request a paper"], ["/leaderboard", "Leaderboard"], ["/plus", "Rewind Plus"]];
function Compose({ token, save, close }: { token: string; save: (mail: object) => Promise<void>; close: () => void }) {
  const [style, setStyle] = useState("loud"); const [big, setBig] = useState("Bas ek paper."); const [small, setSmall] = useState("Phir pakka reel.");
  const [subject, setSubject] = useState(""); const [line, setLine] = useState(""); const [cta, setCta] = useState("Paper kholo"); const [path, setPath] = useState("/papers");
  const [own, setOwn] = useState<{ canvas: HTMLCanvasElement; look: Look; src: string } | null>(null);
  const [src, setSrc] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const look = own ? own.look : STYLES.find((s) => s.id === style)!.look;
  useEffect(() => { // the poster is redrawn a moment after the typing stops
    if (own) { setSrc(own.src); return; }
    let on = true; const t = setTimeout(() => drawPoster(style, big, small, 0.5).then((c) => { if (on) setSrc(c.toDataURL("image/jpeg", 0.8)); }).catch(() => {}), 150);
    return () => { on = false; clearTimeout(t); };
  }, [style, big, small, own]);
  const add = async (f?: File) => { if (!f) return; setErr(""); try { const o = await ownPoster(f); setOwn({ ...o, src: o.canvas.toDataURL("image/jpeg", 0.8) }); } catch (e) { setErr((e as Error).message || "Couldn't read that picture."); } };
  const words = [big, small].map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join(" ");
  const w: Weekly = { id: "new", made: true, subject: subject || "Subject", preheader: "", lines: [line || "Your line goes here."], cta: cta || "Button", path, poster: src ? { src, alt: "", ...look } : null };
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return; setBusy(true); setErr("");
    try { const pic = await putPicture(await toJpeg(own ? own.canvas : await drawPoster(style, big, small)), token); await save({ subject, line, cta, path, pic, alt: own ? subject : words, ...look }); }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <form className="em-make" onSubmit={go}>
      <header className="em-top"><button type="button" className="em-x" aria-label="Close" onClick={close}>{CROSS}</button><div><b>{subject || "New email"}</b></div><button className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving…" : "Save"}</button></header>
      {src ? <Preview w={w} /> : <span className="em-frame skl" />}
      <div className="em-form">
        {err && <p className="nf-note bad" role="alert">{err}</p>}
        <div className="em-styles" role="group" aria-label="Poster style">
          {STYLES.map((s) => <button key={s.id} type="button" aria-pressed={!own && style === s.id} style={{ background: s.look.bg, color: s.look.ink }} onClick={() => { setOwn(null); setStyle(s.id); }}>{s.name}</button>)}
          <label className={own ? "on" : ""}>My picture<input type="file" accept="image/*" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ""; }} /></label>
        </div>
        {!own && <><div className="field"><label htmlFor="em-big">Big words</label><textarea id="em-big" className="input" rows={2} maxLength={90} required value={big} onChange={(e) => setBig(e.target.value)} /></div>
          <div className="field"><label htmlFor="em-small">Small words</label><input id="em-small" className="input" maxLength={120} value={small} onChange={(e) => setSmall(e.target.value)} /></div></>}
        <div className="field"><label htmlFor="em-sub">Subject</label><input id="em-sub" className="input" maxLength={80} required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Reel #47 can wait 📱" /></div>
        <div className="field"><label htmlFor="em-line">Line under the poster</label><input id="em-line" className="input" maxLength={160} required value={line} onChange={(e) => setLine(e.target.value)} placeholder="One question. Then back to scrolling." /></div>
        <div className="em-two"><div className="field"><label htmlFor="em-cta">Button</label><input id="em-cta" className="input" maxLength={30} required value={cta} onChange={(e) => setCta(e.target.value)} /></div>
          <div className="field"><label htmlFor="em-path">Opens</label><div className="select"><select id="em-path" className="input" value={path} onChange={(e) => setPath(e.target.value)}>{PAGES.map(([p, l]) => <option key={p} value={p}>{l}</option>)}</select></div></div></div>
      </div>
    </form>
  );
}
