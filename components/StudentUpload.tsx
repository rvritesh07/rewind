"use client";
// The upload page as a student meets it: the pages first (scan, photos or a PDF), then two quick questions, then done. The
// yellow panel is all of it: a hungry bag while it's empty, the pages once there are some, and what happened after. What
// is sent and read is SmartUpload's work.
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Doodle from "./Doodle";
import Link from "./Link";
import PlaceForm, { type Placed } from "./PlaceForm";
import Scene from "./Scene";
import type { Job } from "./SmartUpload";
import { firstPagePreview } from "@/lib/readPaper";
import { findBody, movePage, type Body } from "@/lib/uploadPick";
import "./studentUpload.css";
const Scanner = dynamic(() => import("./scan/Scanner"), { ssr: false });

type Page = { key: string; file: File; url: string | null; pdf: boolean; scanned: boolean };
export type Paper = { name: string; kind: Job["kind"]; files: File[]; scanned: boolean; bodyId?: string; bodyName?: string; year: number; course?: string; subject?: string };
const MAX_PAGES = 40, MAX = 40 * 1024 * 1024, LAST = "rw-up-last", key = () => Math.random().toString(36).slice(2);
const isImg = (f: File) => /^image\//.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name), isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const POPULAR = ["CBSE", "JAC", "Bihar Board", "UP Board", "JEE Main"];

const EN = {
  title: "Upload a paper", lead: "Your old paper helps next year's batch.", drop: "Drop it in", scan: "Scan with camera", pick: "Photos or a PDF", pickBig: "Choose photos or a PDF", or: "or drop them here", fine: "Question papers only. Blurry is fine.",
  signin: "Sign in to upload", signinLead: "Your name goes on every paper you share.",
  pages: (n: number) => (n === 1 ? "1 page" : `${n} pages`), onePdf: "One PDF", add: "Add pages", more: (n: number) => (n === 1 ? "1 more paper after this" : `${n} more papers after this`), order: "Wrong order? Tap a page, then where it goes.", moving: (n: number) => `Page ${n} picked. Tap where it goes.`, remove: (n: number) => `Remove page ${n}`, page: (n: number) => `Page ${n}`, over: "Start over",
  where: "Where is it from?", wherePh: "University, board or exam", change: "Change", use: (t: string) => `Use “${t}”`, notIn: "Not in our list yet, that's fine", loadErr: "Couldn't load the list. Try again", year: "Which year?", older: "Older", extra: "Know these too?", opt: "optional", course: "Course or class", subject: "Subject",
  needWhere: "Tell us where it's from", needYear: "Pick the year", go: (n: number) => (n === 1 ? "Upload 1 page" : `Upload ${n} pages`), goPdf: "Upload this paper",
  sending: "On its way", prep: "Getting the pages ready", up: "Uploading", stay: "Keep this open for a moment.", cancel: "Cancel",
  got: "Got it. Thank you.", reading: "We're reading it now. You can leave, we'll tell you when it's live.", live: "It's live.", liveSub: "Any student can open it now, with your name on it.", open: "Open it", dup: "Already on Rewind.", dupSub: "Someone shared this one before you. Another year or subject would help.", review: "Almost there.", reviewSub: "We're giving it a quick check. We'll tell you when it's live.", one: "One small question.", another: "Upload another", next: (n: number) => `Next paper (${n} left)`, tell: "Tell me when it's live", telling: "We'll tell you on this phone.",
  failed: "That didn't upload.", retry: "Try again", readErr: "We couldn't use it.", big: "That PDF is larger than 40 MB.", only: "Only photos and PDFs work here.", max: `${MAX_PAGES} pages at most.`,
};
const HI: typeof EN = {
  title: "पेपर अपलोड करें", lead: "आपका पुराना पेपर, अगले बैच के काम का।", drop: "यहाँ छोड़ दें", scan: "कैमरे से स्कैन करें", pick: "फ़ोटो या PDF", pickBig: "फ़ोटो या PDF चुनें", or: "या यहाँ खींचकर छोड़ दें", fine: "सिर्फ़ प्रश्न पत्र। धुंधला भी चलेगा।",
  signin: "अपलोड करने के लिए साइन इन करें", signinLead: "आपके हर पेपर पर आपका नाम आता है।",
  pages: (n) => `${n} पेज`, onePdf: "एक PDF", add: "पेज जोड़ें", more: (n) => `इसके बाद ${n} पेपर और`, order: "क्रम गलत है? पेज दबाएँ, फिर उसकी सही जगह दबाएँ।", moving: (n) => `पेज ${n} चुना है। अब सही जगह दबाएँ।`, remove: (n) => `पेज ${n} हटाएँ`, page: (n) => `पेज ${n}`, over: "फिर से शुरू करें",
  where: "यह कहाँ का है?", wherePh: "यूनिवर्सिटी, बोर्ड या परीक्षा", change: "बदलें", use: (t) => `“${t}” ही रखें`, notIn: "हमारी सूची में नहीं है, कोई बात नहीं", loadErr: "सूची नहीं खुली। फिर से कोशिश करें", year: "किस साल का?", older: "पुराना", extra: "यह भी पता है?", opt: "ज़रूरी नहीं", course: "कोर्स या क्लास", subject: "विषय",
  needWhere: "बताएँ यह कहाँ का है", needYear: "साल चुनें", go: (n) => `${n} पेज अपलोड करें`, goPdf: "यह पेपर अपलोड करें",
  sending: "पेपर जा रहा है", prep: "पेज तैयार हो रहे हैं", up: "अपलोड हो रहा है", stay: "थोड़ी देर यह पेज खुला रखें।", cancel: "रद्द करें",
  got: "मिल गया। धन्यवाद।", reading: "हम इसे पढ़ रहे हैं। आप जा सकते हैं, लाइव होते ही बता देंगे।", live: "पेपर लाइव है।", liveSub: "अब कोई भी स्टूडेंट इसे खोल सकता है, आपके नाम के साथ।", open: "खोलें", dup: "यह पहले से Rewind पर है।", dupSub: "किसी ने इसे पहले शेयर कर दिया था। दूसरे साल या विषय का पेपर काम आएगा।", review: "बस थोड़ा सा और।", reviewSub: "हम इसे एक बार जाँच रहे हैं। लाइव होते ही बता देंगे।", one: "एक छोटा सा सवाल।", another: "एक और अपलोड करें", next: (n) => `अगला पेपर (${n} बाकी)`, tell: "लाइव होने पर बताएँ", telling: "हम इसी फ़ोन पर बता देंगे।",
  failed: "अपलोड नहीं हुआ।", retry: "फिर से कोशिश करें", readErr: "यह काम नहीं आया।", big: "यह PDF 40 MB से बड़ी है।", only: "यहाँ सिर्फ़ फ़ोटो और PDF चलती हैं।", max: `ज़्यादा से ज़्यादा ${MAX_PAGES} पेज।`,
};

const I = {
  cam: <svg viewBox="0 0 24 24" aria-hidden><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 12h8" /></svg>,
  up: <svg viewBox="0 0 24 24" aria-hidden><path d="M12 16V4M6 10l6-6 6 6M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>,
  x: <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>, plus: <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>, find: <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>,
};

export default function StudentUpload({ lang, signedIn, bodies, listErr, reload, job, send, cancel, place, push, turnOn }: {
  lang: string; signedIn: boolean; bodies: Body[]; listErr: boolean; reload: () => void;
  job: Job | undefined; send: (p: Paper) => void; cancel: () => void; place: (p: Placed) => Promise<string | null>; push: "no" | "show" | "on"; turnOn: () => void;
}) {
  const t = lang === "hi" ? HI : EN;
  const [pages, setPages] = useState<Page[]>([]), [queue, setQueue] = useState<File[]>([]); // more PDFs than one: each is a paper of its own, one after the other
  const [over, setOver] = useState(false), [scanning, setScanning] = useState(false), [note, setNote] = useState(""), [moving, setMoving] = useState<number | null>(null);
  const [seen, setSeen] = useState<string | null>(null); // the job whose "Got it" was left behind
  const [body, setBody] = useState<{ id?: string; name: string } | null>(null), [year, setYear] = useState(0), [course, setCourse] = useState(""), [subject, setSubject] = useState(""), [nudge, setNudge] = useState<"" | "where" | "year">("");
  const input = useRef<HTMLInputElement>(null), whereRef = useRef<HTMLElement>(null), yearRef = useRef<HTMLElement>(null), stage = useRef<HTMLElement>(null);
  const [last, setLast] = useState<{ id?: string; name: string } | null>(null);
  useEffect(() => { try { setLast(JSON.parse(localStorage.getItem(LAST) || "null")); } catch { /* private mode */ } }, []);

  const page = (file: File, scanned = false): Page => ({ key: key(), file, url: isPdf(file) ? null : URL.createObjectURL(file), pdf: isPdf(file), scanned });
  const openPdf = (f: File) => { const p = page(f); setPages([p]); firstPagePreview(f, 480).then((url) => { if (url) setPages((ps) => ps.map((x) => (x.key === p.key ? { ...x, url } : x))); }).catch(() => {}); };
  const add = (list: FileList | File[] | null, scanned = false) => {
    const fs = Array.from(list || []); if (!fs.length) return; setNote(""); setMoving(null); if (job) setSeen(job.key);
    const imgs = fs.filter(isImg).sort((a, b) => (scanned ? 0 : a.name.localeCompare(b.name, undefined, { numeric: true }))), pdfs = fs.filter(isPdf), ok = pdfs.filter((f) => f.size <= MAX);
    if (ok.length < pdfs.length) setNote(t.big); else if (!imgs.length && !pdfs.length) setNote(t.only);
    const has = pages.length > 0;
    if (imgs.length && !(has && pages[0].pdf)) { if (pages.length + imgs.length > MAX_PAGES) setNote(t.max); setPages([...pages, ...imgs.slice(0, MAX_PAGES - pages.length).map((f) => page(f, scanned))]); setQueue((q) => [...q, ...ok]); }
    else if (ok.length) { if (has) setQueue((q) => [...q, ...ok]); else { openPdf(ok[0]); setQueue((q) => [...q, ...ok.slice(1)]); } }
  };
  const drop = (i: number) => { const p = pages[i]; if (p.url?.startsWith("blob:")) URL.revokeObjectURL(p.url); setMoving(null); setPages(pages.filter((_, k) => k !== i)); };
  const tap = (i: number) => { if (pages.length < 2) return; if (moving === null) return setMoving(i); if (moving !== i) setPages(movePage(pages, moving, i)); setMoving(null); };
  const clear = () => { pages.forEach((p) => p.url?.startsWith("blob:") && URL.revokeObjectURL(p.url)); setPages([]); setMoving(null); setNote(""); };

  const active = job && job.key !== seen ? job : undefined, failed = active?.state === "error" ? active : undefined;
  const view = !signedIn ? "door" : active?.state === "error" || active?.state === "cancelled" ? (pages.length ? "form" : "empty") : active ? (active.received || active.state !== "busy" && active.state !== "wait" ? "done" : "sending") : pages.length ? "form" : "empty";
  const was = useRef(view);
  useEffect(() => { // each step begins at the panel, not halfway down the last one
    if (was.current === view) return; was.current = view;
    const top = stage.current?.getBoundingClientRect().top ?? 0; if (top < 0 || view === "done") stage.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (view === "done") { clear(); setYear(0); setSubject(""); } // ready for the next one; where it's from stays
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const need = !body ? "where" : !year ? "year" : "", pdf = !!pages[0]?.pdf;
  const go = () => {
    if (need) { setNudge(need); const el = (need === "where" ? whereRef : yearRef).current; el?.scrollIntoView({ block: "center", behavior: "smooth" }); if (need === "where") el?.querySelector<HTMLElement>("input")?.focus({ preventScroll: true }); return; }
    setLast(body); try { localStorage.setItem(LAST, JSON.stringify(body)); } catch { /* private mode */ }
    send({ name: pdf ? pages[0].file.name : `${pages.length} photos`, kind: pdf ? "pdf" : "images", files: pages.map((p) => p.file), scanned: pages.every((p) => p.scanned), bodyId: body!.id, bodyName: body!.id ? undefined : body!.name, year, course: course.trim() || undefined, subject: subject.trim() || undefined });
  };
  const another = () => { if (active) setSeen(active.key); if (queue.length) { openPdf(queue[0]); setQueue(queue.slice(1)); } };

  const files = <input ref={input} type="file" accept="application/pdf,.pdf,image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />;
  const pick = () => input.current?.click();
  const head = (h: string, p?: ReactNode) => <div className="su-t"><h1>{h}</h1>{p && <p>{p}</p>}</div>;
  const why = failed && !pages.length ? <p className="su-note" role="alert"><b>{t.readErr}</b> {failed.msg}</p> : note && <p className="su-note" role="alert">{note}</p>;
  const dropOn = view === "empty" || view === "form" ? { onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); }, onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }, onDrop: (e: React.DragEvent) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); } } : {};

  return (
    <div className={`su is-${view}`}>
      <section ref={stage} className={`su-stage${over ? " over" : ""}`} aria-live="polite" {...dropOn}>
        {files}
        {view === "door" && <>{head(t.title, t.signinLead)}<Scene d="door" size={210} /><div className="su-acts"><Link className="su-b main" href="/account?mode=signin&next=/upload">{t.signin}</Link></div></>}
        {view === "empty" && <>
          {head(over ? t.drop : t.title, t.lead)}<Doodle d="bag" size={210} />
          <div className="su-acts">
            <button type="button" className="su-b main su-cam" onClick={() => setScanning(true)}>{I.cam}{t.scan}</button>
            <button type="button" className="su-b su-pick" onClick={pick}>{I.up}<span className="s">{t.pick}</span><span className="l">{t.pickBig}</span></button>
            <span className="su-or">{t.or}</span>
          </div>
          {why || <p className="su-fine">{t.fine}</p>}</>}
        {view === "form" && <>
          <div className="su-bar"><h1>{pdf ? t.onePdf : t.pages(pages.length)}</h1><button type="button" onClick={() => { clear(); setQueue([]); }}>{t.over}</button></div>
          <ol className="su-pages">
            {pages.map((p, i) => <li key={p.key} className={`${moving === i ? "up" : ""}${p.pdf ? " pdf" : ""}`}>
              <button type="button" className="su-page" onClick={() => tap(i)} aria-pressed={moving === i} aria-label={p.pdf ? p.file.name : t.page(i + 1)} disabled={p.pdf}>{p.url ? <img src={p.url} alt="" loading="lazy" decoding="async" /> : <span className="su-nopic">PDF</span>}{!p.pdf && <i>{i + 1}</i>}</button>
              {!p.pdf && <button type="button" className="su-x" onClick={() => drop(i)} aria-label={t.remove(i + 1)}>{I.x}</button>}</li>)}
            {!pdf && pages.length < MAX_PAGES && <li className="su-add"><button type="button" onClick={pages[0].scanned ? () => setScanning(true) : pick}>{I.plus}<span>{t.add}</span></button></li>}
          </ol>
          {pdf && <p className="su-name">{pages[0].file.name}</p>}
          {why || (moving !== null ? <p className="su-fine">{t.moving(moving + 1)}</p> : pages.length > 1 ? <p className="su-fine">{t.order}</p> : null)}
          {queue.length > 0 && <p className="su-fine">{t.more(queue.length)}</p>}</>}
        {view === "sending" && active && <>
          {head(t.sending, t.stay)}<Doodle d="plane" size={210} />
          <div className="su-go"><div className="su-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(99, Math.round(active.pct * 3))}><i style={{ width: `${Math.max(4, Math.min(100, active.pct * 3))}%` }} /></div>
            <span>{active.step === "prepare" ? t.prep : t.up}</span><button type="button" onClick={cancel}>{t.cancel}</button></div></>}
        {view === "done" && active && <>
          {active.state === "published" ? head(t.live, <>{active.where && <b>{active.where}<br /></b>}{t.liveSub}</>) : active.state === "duplicate" ? head(t.dup, t.dupSub) : active.state === "review" ? (active.ask ? head(t.one) : head(t.review, t.reviewSub)) : head(t.got, t.reading)}
          {active.state === "published" ? <Scene d="juniors" size={210} /> : <Scene d="cabinet" size={210} />}
          {(active.state === "busy" || active.state === "wait") && <div className="su-go"><div className="su-line" aria-hidden><i style={{ width: `${active.pct}%` }} /></div></div>}
          {active.ask && <div className="su-ask"><PlaceForm ask={active.ask} onPlace={place} hi={lang === "hi"} /></div>}
          <div className="su-acts">
            {active.paperId && <Link className="su-b" href={`/paper/${active.paperId}`}>{t.open}</Link>}
            <button type="button" className={`su-b${active.ask ? "" : " main"}`} onClick={another}>{queue.length ? t.next(queue.length) : t.another}</button>
            {push === "show" && active.state !== "published" && <button type="button" className="su-b" onClick={turnOn}>{t.tell}</button>}{push === "on" && <span className="su-fine">{t.telling}</span>}
          </div></>}
      </section>

      {view === "form" && <section className="rw-card su-form">
        {failed && <div className="su-bad" role="alert"><b>{failed.received ? t.readErr : t.failed}</b> {failed.msg}</div>}
        <Where ref={whereRef} t={t} bodies={bodies} listErr={listErr} reload={reload} value={body} last={last} bad={nudge === "where" && !body} set={(b) => { setBody(b); setNudge(""); }} />
        <section ref={yearRef} className={nudge === "year" && !year ? "bad" : ""}><h2 id="su-y">{t.year}</h2><Years t={t} value={year} set={(y) => { setYear(y); setNudge(""); }} /></section>
        <section><h2>{t.extra} <small>{t.opt}</small></h2><div className="su-two">
          <input className="input" value={course} onChange={(e) => setCourse(e.target.value)} maxLength={80} placeholder={t.course} aria-label={t.course} />
          <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} placeholder={t.subject} aria-label={t.subject} /></div></section>
        <div className={`su-send${need ? " wait" : ""}`}><button type="button" className="su-b main" onClick={go}>{need === "where" ? t.needWhere : need === "year" ? t.needYear : pdf ? t.goPdf : t.go(pages.length)}</button></div>
      </section>}
      {scanning && <Scanner lang={lang} onClose={() => setScanning(false)} onDone={(fs) => { setScanning(false); add(fs, true); }} />}
    </div>
  );
}

/** Where the paper is from: one box to type in, the last one used and the busiest boards a tap away, and a name that isn't listed is fine. */
function Where({ ref, t, bodies, listErr, reload, value, last, bad, set }: { ref: React.Ref<HTMLElement>; t: typeof EN; bodies: Body[]; listErr: boolean; reload: () => void; value: { id?: string; name: string } | null; last: { id?: string; name: string } | null; bad: boolean; set: (b: { id?: string; name: string } | null) => void }) {
  const [q, setQ] = useState(""), [at, setAt] = useState(0), id = useId(), typed = q.trim();
  const hits = useMemo(() => findBody(bodies, typed, 6), [bodies, typed]);
  const quick = useMemo(() => [...(last ? [last] : []), ...POPULAR.map((s) => bodies.find((b) => b.short_name === s || b.name === s)).filter((b): b is Body => !!b && b.id !== last?.id).map((b) => ({ id: b.id, name: b.short_name || b.name }))].slice(0, 6), [bodies, last]);
  const own = typed.length >= 3 && !hits.some((b) => b.name.toLowerCase() === typed.toLowerCase() || b.short_name?.toLowerCase() === typed.toLowerCase());
  const opts: { id?: string; name: string; sub?: string | null }[] = typed ? [...hits.map((b) => ({ id: b.id, name: b.name, sub: b.short_name })), ...(own ? [{ name: typed, sub: null }] : [])] : [];
  const choose = (o: { id?: string; name: string }) => { set({ id: o.id, name: o.name }); setQ(""); setAt(0); };
  if (value) return <section ref={ref}><h2>{t.where}</h2><div className="su-chosen"><b>{value.name}</b><button type="button" onClick={() => set(null)}>{t.change}</button></div></section>;
  return (
    <section ref={ref} className={bad && !typed ? "bad" : ""}><h2 id={`${id}h`}>{t.where}</h2>
      <div className="su-find">{I.find}<input className="input" role="combobox" aria-expanded={opts.length > 0} aria-controls={`${id}l`} aria-labelledby={`${id}h`} aria-activedescendant={opts.length ? `${id}${at}` : undefined} autoComplete="off" enterKeyHint="done" maxLength={120} value={q} placeholder={t.wherePh}
        onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(opts.length - 1, i + 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); } else if (e.key === "Enter" && opts[at]) { e.preventDefault(); choose(opts[at]); } else if (e.key === "Escape") setQ(""); }} /></div>
      {opts.length > 0 ? <ul className="su-hits" id={`${id}l`} role="listbox">{opts.map((o, i) => <li key={o.id || "own"} id={`${id}${i}`} role="option" aria-selected={i === at}><button type="button" tabIndex={-1} onClick={() => choose(o)}>{o.id ? <><b>{o.name}</b>{o.sub && <small>{o.sub}</small>}</> : <><b>{t.use(o.name)}</b><small>{t.notIn}</small></>}</button></li>)}</ul>
        : listErr ? <button type="button" className="rw-chip" onClick={reload}>{t.loadErr}</button>
        : !typed && quick.length > 0 && <div className="su-chips">{quick.map((b) => <button key={b.id || b.name} type="button" className="rw-chip" onClick={() => choose(bodies.find((x) => x.id === b.id) || b)}>{b.name}</button>)}</div>}
    </section>);
}
function Years({ t, value, set }: { t: typeof EN; value: number; set: (y: number) => void }) {
  const now = new Date().getFullYear(), top = [0, 1, 2, 3, 4].map((i) => now - i), old = value && !top.includes(value);
  return <div className="su-chips" role="group" aria-labelledby="su-y">{top.map((y) => <button key={y} type="button" className={`rw-chip${value === y ? " on" : ""}`} aria-pressed={value === y} onClick={() => set(y)}>{y}</button>)}
    <span className={`rw-chip su-old${old ? " on" : ""}`}>{old ? value : t.older}<select aria-label={t.older} value={old ? value : ""} onChange={(e) => set(Number(e.target.value))}><option value="" disabled>{t.older}</option>{Array.from({ length: now - 5 - 1989 }, (_, i) => now - 5 - i).map((y) => <option key={y} value={y}>{y}</option>)}</select></span></div>;
}
