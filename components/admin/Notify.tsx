"use client";
// Admin → Notifications: write a short announcement, pick who gets it, test it on your own phone, then send now or later.
// Only students who turned notifications on receive it, and nobody gets more than one announcement a day.
import { db } from "@/lib/db/client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { client } from "@/lib/authClient";
import { fmtDate } from "./shared";
import { askAndSubscribe, pushSupported, subscribe } from "@/lib/push";
import { ensureHuman } from "@/components/Turnstile";

type Body = { id: string; name: string; short_name: string | null };
type Prog = { id: string; name: string };
type Ann = { id: string; title: string; body: string; url: string; audience_label: string | null; status: string; send_at: string; sent_at: string | null; reached: number; delivered: number; skipped: number; opened: number };
type Who = "all" | "body" | "program";

const bodyLabel = (b: Body) => (b.short_name && b.short_name !== b.name ? `${b.name} (${b.short_name})` : b.name);
const istHour = () => Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
const MAX_IN = 2 * 1024 * 1024, TARGET = 50 * 1024; // what may be picked; what phones download (shows at once even on 3G)
/** The picked picture made ready for phones: cut to 2 : 1 from the middle (what Android shows anyway), 720 × 360 at most,
 *  white behind see-through parts, then JPEG at the best quality that stays under 50 KB. */
async function shrink(f: File): Promise<Blob> {
  const bm = await createImageBitmap(f);
  const sw = Math.min(bm.width, bm.height * 2), sh = sw / 2, w = Math.min(720, Math.round(sw)), h = Math.round(w / 2);
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(bm, (bm.width - sw) / 2, (bm.height - sh) / 2, sw, sh, 0, 0, w, h); bm.close();
  const jpeg = (q: number) => new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("Couldn't read that picture."))), "image/jpeg", q));
  let out = await jpeg(0.82);
  for (const q of [0.7, 0.6, 0.5, 0.42]) { if (out.size <= TARGET) break; out = await jpeg(q); }
  return out;
}
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export default function Notify() {
  const sb = client;
  const [token, setToken] = useState("");
  const [bodies, setBodies] = useState<Body[]>([]); const [progs, setProgs] = useState<Prog[]>([]);
  const [who, setWho] = useState<Who>("all"); const [bq, setBq] = useState(""); const [prog, setProg] = useState("");
  const [title, setTitle] = useState(""); const [msg, setMsg] = useState(""); const [open, setOpen] = useState("home"); const [custom, setCustom] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [when, setWhen] = useState<"now" | "later">("now"); const [at, setAt] = useState(() => { const d = new Date(Date.now() + 3600_000); d.setMinutes(0, 0, 0); return localInput(d); });
  const [busy, setBusy] = useState(""); const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [hist, setHist] = useState<Ann[] | null>(null);
  const [pic, setPic] = useState<{ path: string; src: string; kb: number } | null>(null); const [picBusy, setPicBusy] = useState(false);
  const [mine, setMine] = useState<"unknown" | "on" | "off" | "blocked" | "unsupported">("unknown"); // this device
  const [dig, setDig] = useState<{ ok: boolean; text: string } | null>(null); // the daily/weekly test's plain-words result

  const body = useMemo(() => bodies.find((b) => bodyLabel(b) === bq || b.name === bq) || null, [bodies, bq]);
  useEffect(() => { // is this device getting notifications? (needed for tests)
    if (!token) return;
    if (!pushSupported()) { setMine("unsupported"); return; }
    if (Notification.permission === "denied") { setMine("blocked"); return; }
    if (Notification.permission === "granted") subscribe(token).then((ok) => setMine(ok ? "on" : "off")).catch(() => setMine("off")); else setMine("off");
  }, [token]);
  useEffect(() => { sb.auth.getSession().then(({ data }) => setToken(data.session?.access_token || "")); fetch("/api/catalog/bodies").then((r) => r.json()).then((d) => setBodies(d.bodies || [])).catch(() => {}); }, [sb]);
  useEffect(() => { setProg(""); setProgs([]); if (body && sb) db.from("programs").select("id,name").eq("body_id", body.id).eq("active", true).order("name").then(({ data }) => setProgs((data || []) as Prog[])); }, [body, sb]);

  const audience = who === "all" ? { type: "all" } : who === "body" ? (body ? { type: "body", id: body.id } : null) : prog ? { type: "program", id: prog } : null;
  const audLabel = who === "all" ? "Everyone" : who === "body" ? (body ? bodyLabel(body) : "") : `${progs.find((p) => p.id === prog)?.name || ""} · ${body ? body.short_name || body.name : ""}`;
  const url = open === "home" ? "/" : open === "body" && body ? `/papers?body=${body.id}` : open === "upload" ? "/upload" : open === "leaderboard" ? "/leaderboard" : custom.trim() || "/";

  const call = useCallback(async (payload: object) => {
    const r = await fetch("/api/admin/announce", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
    const d = await r.json().catch(() => ({})); if (!r.ok || d.error) throw new Error(d.error || `Error ${r.status}`); return d;
  }, [token]);
  const loadHist = useCallback(() => { if (!token) return; fetch("/api/admin/announce", { headers: { authorization: `Bearer ${token}` }, cache: "no-store" }).then((r) => r.json()).then((d) => setHist((d.list || []) as Ann[])).catch(() => {}); }, [token]);
  useEffect(loadHist, [loadHist]);

  const audKey = JSON.stringify(audience);
  useEffect(() => { // how many students this reaches
    setCount(null); if (!token || !audience) return;
    // -1: the count couldn't be had (says so instead of "Reaches undefined students")
    const t = setTimeout(() => call({ action: "count", audience }).then((d) => setCount(typeof d.count === "number" ? d.count : -1)).catch(() => setCount(-1)), 300);
    return () => clearTimeout(t);
  }, [audKey, token]); // eslint-disable-line react-hooks/exhaustive-deps

  // shortcut: pictures of tests, cancelled or replaced notifications stay on R2 (a few tens of KB each); clear r2/notify/ if it ever matters
  const addPic = async (f: File | undefined) => {
    if (!f) return; if (!/^image\//.test(f.type)) { setNote({ ok: false, text: "Pick a picture (JPG, PNG or WebP)." }); return; }
    if (f.size > MAX_IN) { setNote({ ok: false, text: `That picture is ${(f.size / 1048576).toFixed(1)} MB. Pick one up to 2 MB.` }); return; }
    setPicBusy(true); setNote(null);
    try {
      const blob = await shrink(f); await ensureHuman(); // uploads pass the quick human check (middleware), as Add papers does
      const r = await fetch("/api/storage/presign", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ path: `notify/${crypto.randomUUID()}.jpg` }) });
      const j = await r.json().catch(() => ({})); if (!r.ok || !j.url) throw new Error(j.error || "Picture storage isn't available right now.");
      const put = await fetch(j.url, { method: "PUT", body: blob, headers: { "content-type": "image/jpeg" } }); if (!put.ok) throw new Error(`Upload failed (${put.status})`);
      setPic({ path: j.path, src: URL.createObjectURL(blob), kb: Math.max(1, Math.round(blob.size / 1024)) });
    } catch (e) { setNote({ ok: false, text: (e as Error).message }); }
    finally { setPicBusy(false); }
  };
  const ready = title.trim() && msg.trim() && audience && !picBusy;
  const go = async (action: "test" | "send" | "schedule") => {
    if (!ready || busy) return;
    if (action === "send" && !window.confirm(`Send “${title.trim()}” to ${count != null && count >= 0 ? count : "all matching"} student${count === 1 ? "" : "s"} now? This can't be undone.`)) return;
    setBusy(action); setNote(null);
    try {
      const d = await call({ action, audience, label: audLabel, title, body: msg, url, image: pic?.path, at: action === "schedule" ? new Date(at).toISOString() : undefined });
      if (action === "test") setNote({ ok: d.delivered > 0, text: d.delivered > 0 ? "Sent to your phone. Check how it looks." : "None of your devices get notifications yet. Open this page on your phone and tap “Turn on for this device”." });
      else if (action === "schedule") setNote({ ok: true, text: `Scheduled for ${new Date(d.scheduled).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.` });
      else setNote({ ok: true, text: `Sent to ${d.reached} student${d.reached === 1 ? "" : "s"}${d.skipped ? ` · ${d.skipped} skipped (already got one today)` : ""}.` });
      if (action !== "test") { setTitle(""); setMsg(""); setPic(null); loadHist(); }
    } catch (e) { setNote({ ok: false, text: (e as Error).message }); }
    finally { setBusy(""); }
  };
  const cancel = async (id: string) => { try { await call({ action: "cancel", id }); loadHist(); } catch (e) { setNote({ ok: false, text: (e as Error).message }); } };
  const late = when === "now" && (istHour() >= 22 || istHour() < 7);

  return (
    <div className="panel nf">
      {mine !== "on" && mine !== "unknown" && (
        <p className="nf-note bad" style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <span>{mine === "off" ? "This device doesn't get notifications yet, so tests can't reach it." : mine === "blocked" ? "Notifications are blocked for Rewind on this device — allow them in the browser's site settings to get tests." : "This browser can't receive notifications (on iPhone, add Rewind to the Home Screen first)."}</span>
          {mine === "off" && <button className="btn btn-sm" onClick={async () => setMine((await askAndSubscribe(token).catch(() => false)) ? "on" : Notification.permission === "denied" ? "blocked" : "off")}>Turn on for this device</button>}
        </p>
      )}
      {/* Rewind's own daily notification and weekly email: one button to send both to yourself and see what came back */}
      <p className={`nf-note${dig ? (dig.ok ? " ok" : " bad") : ""}`} style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <span>{dig ? dig.text : "Rewind's own messages: the daily notification and the weekly email."}</span>
        <button className="btn btn-sm" disabled={busy === "digest"} onClick={async () => {
          setBusy("digest"); setDig(null);
          try {
            const r = await fetch("/api/push/digest", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ test: true, email: true }) });
            const j = await r.json() as { you?: { phones?: number; unsubscribed?: boolean; mailWorking?: boolean }; push?: { reached?: number; noSub?: number }; email?: { sent?: number; outcomes?: Record<string, number> }; error?: string };
            if (!r.ok) { setDig({ ok: false, text: j.error || `Failed (${r.status})` }); return; }
            const p = j.you?.phones ? (j.push?.reached ? "Notification sent." : "Notification couldn't be delivered to this account's phones.") : "No notification: this account has no device signed up (use “Turn on for this device” above).";
            const out = j.email?.outcomes || {}; const why = Object.keys(out)[0];
            const m = j.email?.sent ? "Email sent — check Promotions and Spam too." : why === "suppressed" ? "Email blocked: this address is on the mail service's suppression list (an earlier bounce or spam report)."
              : why === "opted-out" ? "Email blocked: this address is unsubscribed." : why === "mail-not-set-up" ? "Email not sent: sending isn't configured on this deployment."
              : why ? `Email not sent: ${why}.` : "Email not sent.";
            setDig({ ok: Boolean(j.push?.reached || j.email?.sent), text: `${p} ${m}` });
          } catch (e) { setDig({ ok: false, text: (e as Error).message }); }
          finally { setBusy(""); }
        }}>{busy === "digest" ? "Sending…" : "Send today's to me"}</button>
        <button className="btn btn-sm" disabled={busy === "dry"} title="Counts who today's notification would reach. Sends nothing." onClick={async () => {
          setBusy("dry"); setDig(null);
          try {
            const r = await fetch("/api/push/digest", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ dryRun: true }) });
            const j = await r.json() as { wouldGetNotified?: number; wouldGetEmail?: number; last?: { at: string; ok: boolean; result: string } | null; error?: string };
            if (!r.ok) { setDig({ ok: false, text: j.error || `Failed (${r.status})` }); return; }
            const last = !j.last ? "It has never run on its own yet." : `Last automatic run ${new Date(j.last.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}: ${j.last.ok ? "worked" : "failed"} (${j.last.result}).`;
            setDig({ ok: !!j.last?.ok, text: `Still to get one today: ${j.wouldGetNotified ?? 0} (students with notifications on who had none in the last 20 hours). Weekly email: ${j.wouldGetEmail ?? 0}. ${last}` });
          } catch (e) { setDig({ ok: false, text: (e as Error).message }); }
          finally { setBusy(""); }
        }}>{busy === "dry" ? "Checking…" : "Who would get today's?"}</button>
        <button className="btn btn-sm" disabled={busy === "all"} onClick={async () => {
          if (!window.confirm("Send one fun notification to everyone with notifications on, right now? This can't be undone.")) return;
          setBusy("all"); setDig(null);
          try {
            const r = await fetch("/api/push/digest", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ all: true }) });
            const j = await r.json() as { push?: { students: number; reached: number; failed: Record<string, number> }; error?: string };
            const p = j.push; const bad = Object.entries(p?.failed || {}).map(([k, n]) => `${n} × ${k}`).join(", ");
            setDig(p ? { ok: p.reached > 0, text: `Reached ${p.reached} of ${p.students} student${p.students === 1 ? "" : "s"}.${bad ? ` Phones that refused it: ${bad}.` : ""}` } : { ok: false, text: j.error || `Failed (${r.status})` });
          } catch (e) { setDig({ ok: false, text: (e as Error).message }); }
          finally { setBusy(""); }
        }}>{busy === "all" ? "Sending…" : "Send one to everyone now"}</button>
        <button className="btn btn-sm" disabled={busy === "mail"} onClick={async () => {
          const ask = async (b: object) => { const r = await fetch("/api/push/digest", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || `Failed (${r.status})`); return j; };
          setBusy("mail"); setDig(null); let sent = 0;
          try {
            const n = (await ask({ dryRun: true })).wouldGetEmail as number;
            if (!n) { setDig({ ok: true, text: "Everyone has already been emailed today." }); return; }
            if (!window.confirm(`Email ${n} account${n === 1 ? "" : "s"} now? This can't be undone.`)) return;
            const why: Record<string, number> = {}; let more = true;
            while (more) {
              const e = (await ask({ mailAll: true })).email as { sent?: number; outcomes?: Record<string, number>; more?: boolean; error?: string };
              sent += e.sent || 0; for (const [k, v] of Object.entries(e.outcomes || {})) if (k !== "sent") why[k] = (why[k] || 0) + v;
              if (e.error && !Object.keys(why).length) why[e.error] = 1;
              more = !!e.more && !e.error; setDig({ ok: true, text: `Sending… ${sent} of ${n} so far. Keep this page open.` });
            }
            const bad = Object.entries(why).map(([k, v]) => `${v} × ${k}`).join(", ");
            setDig({ ok: sent > 0, text: `Emailed ${sent} of ${n} accounts.${bad ? ` Not sent: ${bad}. Tap again to retry the failed ones.` : ""}` });
          } catch (e) { setDig({ ok: false, text: `Stopped after ${sent}: ${(e as Error).message}. Tap again to carry on; nobody gets it twice.` }); }
          finally { setBusy(""); }
        }}>{busy === "mail" ? "Emailing…" : "Email everyone now"}</button>
      </p>
      <div className="nf-grid">
        <div className="nf-form">
          <div className="field"><label>Who gets it</label>
            <div className="lang nf-who">
              <button aria-pressed={who === "all"} onClick={() => setWho("all")}>Everyone</button>
              <button aria-pressed={who === "body"} onClick={() => setWho("body")}>A university / board</button>
              <button aria-pressed={who === "program"} onClick={() => setWho("program")}>A course</button>
            </div>
          </div>
          {who !== "all" && (
            <div className="field"><label>University / board</label>
              <input className="input" list="nf-bodies" value={bq} onChange={(e) => setBq(e.target.value)} placeholder="Search — e.g. Sido Kanhu Murmu University" autoComplete="off" />
              <datalist id="nf-bodies">{bodies.map((b) => <option key={b.id} value={bodyLabel(b)} />)}</datalist>
            </div>
          )}
          {who === "program" && body && (
            <div className="field"><label>Course</label>
              <div className="select"><select className="input" value={prog} onChange={(e) => setProg(e.target.value)}>
                <option value="">{progs.length ? "Pick a course" : "No courses yet"}</option>{progs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></div>
            </div>
          )}
          <p className="hint nf-count">{!audience ? "Pick who it's for." : count === null ? "Counting…" : count < 0 ? "Couldn't count right now — it still sends to everyone in this group with notifications on." : count === 0 ? "No one yet — nobody in this group has notifications on." : `Reaches ${count} student${count === 1 ? "" : "s"} with notifications on.`}
            {who !== "all" && <> Students count as part of a university or course when they saved, uploaded or asked for its papers.</>}</p>

          <div className="field"><label>Title <span className="nf-n">{title.length}/60</span></label><input className="input" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. JAC Class 12 papers 2026 are up" /></div>
          <div className="field"><label>Message <span className="nf-n">{msg.length}/140</span></label><textarea className="input" rows={2} maxLength={140} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="One short line. e.g. All 12 subjects, free to download." /></div>
          <div className="field"><label>Picture <span className="nf-n">optional</span></label>
            {pic ? (
              <div className="nf-pick"><img src={pic.src} alt="" /><span className="hint">Ready · {pic.kb} KB</span><button className="btn btn-sm" onClick={() => setPic(null)}>Remove</button></div>
            ) : (
              <label className="btn btn-sm nf-add">{picBusy ? "Adding…" : "Add a picture"}<input type="file" accept="image/*" hidden disabled={picBusy} onChange={(e) => { void addPic(e.target.files?.[0]); e.target.value = ""; }} /></label>
            )}
            <p className="hint">Shown under the message on Android phones and Chrome on Windows; iPhones and Macs show the text only. Up to 2 MB; it is cut to 2 : 1 from the middle and made small (about 50 KB) so it shows at once.</p>
          </div>
          <div className="field"><label>Opens</label>
            <div className="select"><select className="input" value={open} onChange={(e) => setOpen(e.target.value)}>
              <option value="home">Home page</option>
              {body && <option value="body">{body.short_name || body.name} papers</option>}
              <option value="upload">Upload page</option><option value="leaderboard">Leaderboard</option><option value="custom">Another page…</option>
            </select></div>
            {open === "custom" && <input className="input" style={{ marginTop: 8 }} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Paste a Rewind link, e.g. /paper/…" />}
          </div>

          <div className="field"><label>When</label>
            <div className="lang"><button aria-pressed={when === "now"} onClick={() => setWhen("now")}>Now</button><button aria-pressed={when === "later"} onClick={() => setWhen("later")}>Later</button></div>
            {when === "later" && <input className="input" type="datetime-local" style={{ marginTop: 8 }} value={at} onChange={(e) => setAt(e.target.value)} />}
            {late && <p className="hint nf-warn">It&apos;s night in India — students may be asleep. Consider scheduling it for the morning.</p>}
          </div>

          {note && <p className={`nf-note ${note.ok ? "ok" : "bad"}`}>{note.text}</p>}
          <div className="nf-acts">
            <button className="btn" disabled={!ready || !!busy} onClick={() => go("test")}>{busy === "test" ? "Sending…" : "Send a test to my phone"}</button>
            <button className="btn btn-primary" disabled={!ready || !!busy || count === 0} onClick={() => go(when === "now" ? "send" : "schedule")}>{busy === "send" ? "Sending…" : busy === "schedule" ? "Saving…" : when === "now" ? "Send now" : "Schedule"}</button>
          </div>
          <p className="hint">Each student gets at most one announcement a day — extra ones skip them.</p>
        </div>

        <div className="nf-prev" aria-label="Preview">
          <span className="hint">Preview</span>
          <div className="nf-phone">
            <div className="nf-card">
              <span className="nf-ic" aria-hidden><svg viewBox="0 0 40 40" width="30" height="30"><rect x="2" y="2" width="36" height="36" rx="10" fill="#FFD43B" /><path d="M18.5 12 11.5 20l7 8M28.5 12l-7 8 7 8" fill="none" stroke="#16181D" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              <div><div className="nf-h"><b>{title || "Title"}</b><span>Rewind · now</span></div><p>{msg || "Your message"}</p>{pic && <img className="nf-card-pic" src={pic.src} alt="" />}</div>
            </div>
          </div>
          <span className="hint">Opens: {url}</span>
        </div>
      </div>

      <h3 className="nf-hist-h">Sent &amp; scheduled</h3>
      {!hist ? <p className="hint">Loading…</p> : !hist.length ? <p className="hint">Nothing sent yet.</p> : (
        <div className="nf-hist">{hist.map((a) => (
          <div key={a.id} className="nf-row">
            <div className="nf-row-main"><b>{a.title}</b><span>{a.body}</span>
              <span className="hint">{a.audience_label || "Everyone"} · {a.status === "scheduled" ? `scheduled for ${new Date(a.send_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : a.status === "sent" ? `sent ${fmtDate(a.sent_at || a.send_at)}` : a.status}</span></div>
            {a.status === "sent" ? (
              <div className="nf-stats"><span><b>{a.reached}</b>reached</span><span><b>{a.opened}</b>opened</span>{a.skipped > 0 && <span><b>{a.skipped}</b>skipped</span>}</div>
            ) : a.status === "scheduled" ? <button className="btn btn-sm" onClick={() => cancel(a.id)}>Cancel</button> : null}
          </div>
        ))}</div>
      )}
    </div>
  );
}
