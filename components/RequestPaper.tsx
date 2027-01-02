"use client";
// "Can't find your paper? Request it" — tells the admin exactly what students are looking for.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Ask, popular, useBodies, Years, type Choice } from "./Ask";
import Scene from "./Scene";
import { isSem, natural, rank } from "./sky/SkyFinder";
import { ensureHuman } from "./Turnstile";
import { authHeader } from "./feedbackSend";
import { offerNotify } from "@/lib/push";
import { sfx } from "@/lib/sound";
import { useCatalog } from "@/lib/useCatalog";
import { bodyLabel, loc } from "@/lib/util";
import type { Lang } from "@/lib/i18n";

type Pre = { body?: string; course?: string; semester?: string; subject?: string; year?: string };
// empty: what an empty list says; the button to open the form sits under it, and the form takes its place.
// band: the grey strip (a line of text and a button) in place of the one-line button. doodle: with the little parachute (not on the home page, which has enough of them)
export default function RequestPaper({ lang, pre = {}, open: start = false, band = false, doodle = false, empty, more }: { lang: Lang; pre?: Pre; open?: boolean; band?: boolean; doodle?: boolean; empty?: ReactNode; more?: ReactNode }) {
  const hi = lang === "hi", tx = (en: string, h: string) => (hi ? h : en);
  const [open, setOpen] = useState(start); const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false); const [err, setErr] = useState("");
  const box = useRef<HTMLDivElement>(null), form = useRef<HTMLFormElement>(null);
  // the form becomes a short "Request received": bring it into view, so it isn't left above the screen
  useEffect(() => { if (sent) box.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [sent]);
  const [hp, setHp] = useState(""); // honeypot: hidden field only bots fill in
  const known = (name?: string): Choice | null => (name ? { name } : null);
  const [body, setBody] = useState(known(pre.body)), [course, setCourse] = useState(known(pre.course)), [subject, setSubject] = useState(known(pre.subject)), [year, setYear] = useState(Number(pre.year) || 0), [note, setNote] = useState("");

  // what Rewind knows about the board they picked: its courses, and the subjects in them, a tap away
  const list = useBodies(open), facets = useCatalog(null, open);
  const quick = useMemo(() => popular(list.bodies), [list.bodies]);
  const inBody = useMemo(() => (facets || []).filter((x) => body && (body.id ? x.body_id === body.id : [x.body, x.body_short, bodyLabel(lang, x)].includes(body.name))), [facets, body, lang]);
  const courses = useMemo(() => natural(rank(inBody, (x) => x.program_id, (x) => ({ id: x.program_id, t: loc(lang, x.program, x.program_hi) }))).map((o) => ({ id: o.id, name: o.t, short_name: null })), [inBody, lang]);
  const inCourse = useMemo(() => (course?.name ? inBody.filter((x) => x.program_id === course.id || loc(lang, x.program, x.program_hi) === course.name) : inBody), [inBody, course, lang]);
  const subjects = useMemo(() => rank(inCourse, (x) => loc(lang, x.subject, x.subject_hi), (x) => ({ id: x.subject_id, t: loc(lang, x.subject, x.subject_hi) })).map((o) => ({ id: o.id, name: o.t, short_name: null })), [inCourse, lang]);
  const same = inCourse.filter((x) => loc(lang, x.subject, x.subject_hi) === subject?.name), sems = new Set(same.filter((x) => course?.name && isSem(x.variant)).map((x) => x.variant));
  const semester = pre.semester || (sems.size === 1 ? [...sems][0] : ""); // the subject says it: nobody has to type it
  const askCourse = !!course || courses.length > 1, wait = !!body && !facets, ready = !!body && !wait && (!askCourse || !!course) && !!subject;

  // each answer brings the next question: when the form no longer fits where it is, its top moves up under the header
  const answered = [body, course, subject].filter(Boolean).length, was = useRef(answered);
  useEffect(() => { if (was.current === answered) return; was.current = answered; const r = form.current?.getBoundingClientRect(); if (r && (r.top < 64 || r.bottom > innerHeight - 76)) form.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, [answered]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!ready || busy) return; setBusy(true); setErr("");
    const clean = (v: string | undefined, n: number) => v?.trim().slice(0, n) || null;
    let ok = false;
    try {
      await ensureHuman();
      // sent under the catalogue's own names, so the same paper asked for in Hindi or by a short name counts as one
      const names = { body: inBody[0]?.body || body!.name, course: course?.name ? inCourse[0]?.program || course.name : courses.length === 1 ? inBody[0].program : "", subject: same[0]?.subject || subject!.name };
      // signed in, the request is theirs: they hear back (notification, email) and see it in their account
      const r = await fetch("/api/request", { method: "POST", headers: { "content-type": "application/json", ...(await authHeader()) }, body: JSON.stringify({ body: clean(names.body, 120), course: clean(names.course, 80), semester: clean(semester, 40), subject: clean(names.subject, 120), year: year ? String(year) : null, note: clean(note, 500), company: hp }) });
      ok = r.ok;
    } catch { ok = false; }
    setBusy(false); if (!ok) { sfx("wrong"); setErr(hi ? "भेज नहीं पाए। फिर से कोशिश करें।" : "Couldn't send. Please try again."); } else { sfx("ok"); setSent(true); offerNotify("request"); }
  };
  if (sent) return <div ref={box} className="rq rq-done" role="status"><span className="rq-ic">✓</span><div><b>{hi ? "रिक्वेस्ट मिल गई" : "Request received"}</b><p>{hi ? "हम ये पेपर ढूँढकर जल्द जोड़ेंगे।" : "We'll look for this paper and add it as soon as we can."}</p></div></div>;
  if (!open && empty) return <div className="rw-empty">{empty}<div className="rw-empty-acts"><button type="button" className="rw-btn ink" onClick={() => setOpen(true)}>{tx("Request paper", "पेपर माँगें")}</button>{more}</div></div>;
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
    <form ref={form} className="rq rq-form" onSubmit={submit}>
      <div className="rq-head"><b>{hi ? "पेपर रिक्वेस्ट करें" : "Request a paper"}</b><button type="button" className="rq-x" aria-label={hi ? "बंद करें" : "Close"} onClick={() => setOpen(false)}>✕</button></div>
      <input className="rq-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} name="company" />
      <Ask label={tx("Which board, university or exam?", "कौन-सा बोर्ड, यूनिवर्सिटी या परीक्षा?")} ph={tx("Type its name", "नाम लिखें")} hi={hi} items={list.bodies} quick={quick} own err={list.err} reload={list.reload} value={body} set={(b) => { setBody(b); if (body) { setCourse(null); setSubject(null); } }} />
      {body && askCourse && <Ask label={tx("Which class or course?", "कौन-सी क्लास या कोर्स?")} ph={tx("Type its name", "नाम लिखें")} hi={hi} items={courses} quick={courses.slice(0, courses.length > 8 ? 5 : 8)} own skip={tx("Not sure", "पता नहीं")} value={course} set={(c) => { setCourse(c); if (course) setSubject(null); }} />}
      {(subject || body && !wait && (!askCourse || course)) && <Ask label={tx("Which subject or paper?", "कौन-सा विषय या पेपर?")} ph={tx("Type its name", "नाम लिखें")} hi={hi} items={subjects} quick={subjects.slice(0, 4)} own value={subject} set={setSubject} />}
      {ready && <>
        <Years label={tx("Which year?", "किस साल का?")} hi={hi} any={tx("Any year", "कोई भी साल")} value={year} set={setYear} />
        <textarea rows={1} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tx("Anything else? (optional)", "कुछ और? (ज़रूरी नहीं)")} aria-label={tx("Anything else? (optional)", "कुछ और? (ज़रूरी नहीं)")} />
        {err && <p className="ac-msg err" role="alert">{err}</p>}
        <button className="btn btn-primary ac-go" disabled={busy} type="submit">{busy ? "…" : hi ? "रिक्वेस्ट भेजें" : "Send request"}</button>
      </>}
    </form>
  );
}
