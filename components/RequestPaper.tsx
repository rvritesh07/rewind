"use client";
// "Can't find your paper? Request it" — tells the admin exactly what students are looking for.
import { useEffect, useRef, useState } from "react";
import Scene from "./Scene";
import { ensureHuman } from "./Turnstile";
import { authHeader } from "./feedbackSend";
import { offerNotify } from "@/lib/push";
import { sfx } from "@/lib/sound";
import type { Lang } from "@/lib/i18n";

type Pre = { body?: string; course?: string; semester?: string; subject?: string; year?: string };
// band: the grey strip (a line of text and a button) in place of the one-line button. doodle: with the little parachute (not on the home page, which has enough of them)
export default function RequestPaper({ lang, pre = {}, open: start = false, band = false, doodle = false }: { lang: Lang; pre?: Pre; open?: boolean; band?: boolean; doodle?: boolean }) {
  const hi = lang === "hi";
  const [open, setOpen] = useState(start); const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false); const [err, setErr] = useState("");
  const box = useRef<HTMLDivElement>(null);
  // the long form becomes a short "Request received": bring it into view, so it isn't left above the screen
  useEffect(() => { if (sent) box.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [sent]);
  const [hp, setHp] = useState(""); // honeypot: hidden field only bots fill in
  const [f, setF] = useState({ body: pre.body || "", course: pre.course || "", semester: pre.semester || "", subject: pre.subject || "", year: pre.year || "", note: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    const clean = (v: string, n: number) => v.trim().slice(0, n) || null;
    let ok = false;
    try {
      await ensureHuman();
      // signed in, the request is theirs: they hear back (notification, email) and see it in their account
      const r = await fetch("/api/request", { method: "POST", headers: { "content-type": "application/json", ...(await authHeader()) }, body: JSON.stringify({ body: f.body.trim().slice(0, 120), course: clean(f.course, 80), semester: clean(f.semester, 40), subject: f.subject.trim().slice(0, 120), year: clean(f.year, 20), note: clean(f.note, 500), company: hp }) });
      ok = r.ok;
    } catch { ok = false; }
    setBusy(false); if (!ok) { sfx("wrong"); setErr(hi ? "भेज नहीं पाए। फिर से कोशिश करें।" : "Couldn't send. Please try again."); } else { sfx("ok"); setSent(true); offerNotify("request"); }
  };
  if (sent) return <div ref={box} className="rq rq-done" role="status"><span className="rq-ic">✓</span><div><b>{hi ? "रिक्वेस्ट मिल गई" : "Request received"}</b><p>{hi ? "हम ये पेपर ढूँढकर जल्द जोड़ेंगे।" : "We'll look for this paper and add it as soon as we can."}</p></div></div>;
  if (!open && band) return (
    <div className={`rw-request${doodle ? " rq-band" : ""}`}>{doodle && <Scene d="chute" size={104} later />}<p><b>{hi ? "आपका पेपर नहीं मिला?" : "Can't find your paper?"}</b> {hi ? "बताइए कौन-सा, हम उसे ढूँढकर जोड़ देंगे।" : "Tell us which one and we'll find it and add it."}</p>
      <button type="button" className="rw-btn line" onClick={() => setOpen(true)}>{hi ? "पेपर रिक्वेस्ट करें" : "Request a paper"}</button></div>);
  if (!open) return (
    <button type="button" className="rq rq-cta" onClick={() => setOpen(true)}>
      <span className="rq-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></span>
      <span><b>{hi ? "आपका पेपर नहीं मिला?" : "Can't find your paper?"}</b><small>{hi ? "बताइए — हम उसे ढूँढकर जोड़ देंगे" : "Request it — we'll find it and add it"}</small></span>
      <svg className="pr-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
    </button>
  );
  return (
    <form className="rq rq-form" onSubmit={submit}>
      <div className="rq-head"><b>{hi ? "पेपर रिक्वेस्ट करें" : "Request a paper"}</b><button type="button" className="rq-x" aria-label={hi ? "बंद करें" : "Close"} onClick={() => setOpen(false)}>✕</button></div>
      <input className="rq-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} name="company" />
      <div className="rq-grid">
        <label className="af rq-wide"><span>{hi ? "यूनिवर्सिटी / बोर्ड / परीक्षा *" : "University / board / exam *"}</span><input required minLength={2} maxLength={120} value={f.body} onChange={set("body")} placeholder={hi ? "जैसे: सिदो कान्हू मुर्मू यूनिवर्सिटी" : "e.g. Sido Kanhu Murmu University"} /></label>
        <label className="af"><span>{hi ? "विषय *" : "Subject *"}</span><input required minLength={2} maxLength={120} value={f.subject} onChange={set("subject")} placeholder={hi ? "जैसे: इतिहास" : "e.g. History"} /></label>
        <label className="af"><span>{hi ? "साल" : "Year"}</span><input maxLength={20} inputMode="numeric" value={f.year} onChange={set("year")} placeholder="2024" /></label>
        <label className="af"><span>{hi ? "कोर्स" : "Course"}</span><input maxLength={80} value={f.course} onChange={set("course")} placeholder="BA / B.Sc / Class 12" /></label>
        <label className="af"><span>{hi ? "सेमेस्टर" : "Semester"}</span><input maxLength={40} value={f.semester} onChange={set("semester")} placeholder="Semester 2" /></label>
        <label className="af rq-wide"><span>{hi ? "कुछ और (वैकल्पिक)" : "Anything else (optional)"}</span><textarea maxLength={500} rows={2} value={f.note} onChange={set("note")} /></label>
      </div>
      {err && <p className="ac-msg err">{err}</p>}
      <button className="btn btn-primary ac-go" disabled={busy} type="submit">{busy ? "…" : hi ? "रिक्वेस्ट भेजें" : "Send request"}</button>
    </form>
  );
}
