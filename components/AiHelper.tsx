"use client";
// Revi — Rewind's paper buddy. On a paper page it opens that paper's questions; everywhere else it asks for photos or a
// PDF first. Each question gets "Ask Revi": the answer, the working, and one thing to remember. Answers are made once
// by free open models and saved, so most open instantly. Styled like the rest of Rewind: sky tint, soft cards.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import type { Lang } from "@/lib/i18n";
import { exportKey, optText, ownLabels, qText } from "./revi/exportKey";
import ReviMark from "./revi/ReviMark";
import { useSheetDrag } from "./sheetDrag";
import { supabase } from "@/lib/supabase";
import "./revi/revi.css";
// the typesetter (Markdown + maths) loads only when an answer is shown
const Md = dynamic(() => import("./revi/Md"), { ssr: false, loading: () => <p className="rv-mdwait" aria-hidden="true"><i /><i /><i /></p> });

type Q = { key: string; n: string; text: string; marks?: number; options?: string[]; figure?: boolean; section?: string };
// md: an answer key in Markdown (current); answer/steps/tip: answers saved before that
type A = { md?: string; answer?: string; steps?: string[]; tip?: string };
type St = { a?: A; fresh?: boolean; busy?: boolean; live?: boolean; err?: string; open?: boolean; reported?: boolean; copied?: boolean };
const ERR_MARK = "[[revi:error]]"; // a streamed answer that broke off ends with this (app/api/ai)

const T = {
  en: {
    fabPaper: "Ask Revi about this paper", fabAny: "Ask Revi — the answer key for any paper", who: "The answer key for any paper",
    nudge: "Stuck on a question? Ask me.", nudgeX: "Dismiss",
    pause: "Pause", cont: "Continue", answered: (a: number, b: number) => `${a} of ${b} answered`, answering: (a: number, b: number) => `Answering… ${a} of ${b}`, allDone: (n: number) => `All ${n} answered`, export: "Export", fmt: { pdf: "PDF document", word: "Word document", text: "Plain text" }, yours: "Your paper",
    ask: "Ask Revi", busy: "Working it out…", writing: "Writing…", hide: "Hide answer", again: "Show answer",
    ans: "Answer", how: "How to get there", cut: "The answer stopped early. Tap Ask Revi to try again.", tip: "Remember", copy: "Copy", copied: "Copied", report: "Wrong answer?", reported: "Thanks — flagged for a recheck",
    foot: "Revi can make mistakes. Check important answers with your book or teacher.",
    readingPaper: "Reading this paper", readingYours: "Reading your paper", firstTime: "The first read takes about a minute. After that it's instant for everyone.",
    page: (a: number, b: number) => `Part ${a} of ${b}`,
    scan: "This paper has no file I can read.", none: "I couldn't find any questions here. Clearer photos usually help.", retry: "Try again",
    fig: "has a diagram", close: "Close", marks: (n: number) => `${n} mark${n === 1 ? "" : "s"}`,
    hello: "Get the answer key in seconds", helloS: "Upload any question paper. Revi writes a clear, exam-ready answer for every question.",
    cam: "Scan with camera", pick: "Upload your paper", tips: ["Photos or PDF", "up to 10 pages"],
    another: "Try another paper", signT: "Sign in to use Revi", signS: "Revi is free for every Rewind student. Sign in once and it works on any paper.", signIn: "Sign in", signUp: "Create a free account", tooBig: "That PDF is too big — try photos of the pages instead.",
  },
  hi: {
    fabPaper: "इस पेपर के बारे में Revi से पूछें", fabAny: "Revi से पूछें — किसी भी पेपर की उत्तर कुंजी", who: "किसी भी पेपर की उत्तर कुंजी",
    nudge: "किसी प्रश्न पर अटके हैं? मुझसे पूछें।", nudgeX: "हटाएँ",
    pause: "रोकें", cont: "जारी रखें", answered: (a: number, b: number) => `${b} में से ${a} हल`, answering: (a: number, b: number) => `हल कर रहे हैं… ${b} में से ${a}`, allDone: (n: number) => `सभी ${n} हल`, export: "एक्सपोर्ट", fmt: { pdf: "PDF फ़ाइल", word: "Word फ़ाइल", text: "सादा टेक्स्ट" }, yours: "आपका पेपर",
    ask: "Revi से पूछें", busy: "सोच रहा है…", writing: "लिख रहा है…", hide: "उत्तर छिपाएँ", again: "उत्तर देखें",
    ans: "उत्तर", how: "कैसे हल करें", cut: "उत्तर बीच में रुक गया। फिर से Revi से पूछें।", tip: "याद रखें", copy: "कॉपी", copied: "कॉपी हुआ", report: "उत्तर गलत है?", reported: "धन्यवाद — दोबारा जाँचेंगे",
    foot: "Revi से गलती हो सकती है। ज़रूरी उत्तर किताब या टीचर से मिलाएँ।",
    readingPaper: "यह पेपर पढ़ रहे हैं", readingYours: "आपका पेपर पढ़ रहे हैं", firstTime: "पहली बार लगभग एक मिनट लगता है। उसके बाद सबके लिए तुरंत खुलेगा।",
    page: (a: number, b: number) => `भाग ${a} / ${b}`,
    scan: "इस पेपर में पढ़ने लायक फ़ाइल नहीं है।", none: "मुझे यहाँ कोई प्रश्न नहीं मिला। साफ़ फ़ोटो से मदद मिलती है।", retry: "फिर कोशिश करें",
    fig: "चित्र वाला", close: "बंद करें", marks: (n: number) => `${n} अंक`,
    hello: "सेकंडों में उत्तर कुंजी पाएँ", helloS: "कोई भी प्रश्न पत्र अपलोड करें। Revi हर प्रश्न का साफ़, परीक्षा जैसा उत्तर लिखेगा।",
    cam: "कैमरे से स्कैन करें", pick: "अपना पेपर अपलोड करें", tips: ["फ़ोटो या PDF", "10 पेज तक"],
    another: "दूसरा पेपर", signT: "Revi इस्तेमाल करने के लिए साइन इन करें", signS: "Revi हर Rewind स्टूडेंट के लिए मुफ़्त है। एक बार साइन इन करें, हर पेपर पर काम करता है।", signIn: "साइन इन", signUp: "मुफ़्त अकाउंट बनाएँ", tooBig: "PDF बहुत बड़ी है — पेजों की फ़ोटो डालें।",
  },
};

const X = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
const Cam = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
const Doc = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 13h6M9 17h4" /></svg>;

// Photos are shrunk in the browser first, so a whole paper fits in one upload.
async function shrink(f: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(f); const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b || f), "image/jpeg", 0.8));
  } catch { return f; }
}

/** paperId: Revi answers that paper. Without it: the student shows Revi their own paper first. */
export default function AiHelper({ paperId, lang }: { paperId?: string; lang: Lang; label?: string }) {
  const t = T[lang]; const [open, setOpen] = useState(false); const [ready, setReady] = useState(false);
  const [qs, setQs] = useState<Q[] | null>(null); const [state, setState] = useState<"idle" | "loading" | "scan" | "error">("idle"); const [err, setErr] = useState("");
  const [st, setSt] = useState<Record<string, St>>({}); const [up, setUp] = useState(""); const fileIn = useRef<HTMLInputElement>(null); const camIn = useRef<HTMLInputElement>(null);
  const [running, setRunning] = useState(false); const stop = useRef(false); const [nudge, setNudge] = useState(false);
  // the button steps aside while you scroll down through content, and comes back when you scroll up or stop
  const [away, setAway] = useState(false);
  useEffect(() => {
    let last = scrollY, idle = 0;
    const on = () => {
      const y = scrollY, d = y - last; last = y; clearTimeout(idle);
      if (d > 6 && y > 160) setAway(true); else if (d < -6) setAway(false);
      idle = window.setTimeout(() => setAway(false), 1400);
    };
    addEventListener("scroll", on, { passive: true });
    return () => { removeEventListener("scroll", on); clearTimeout(idle); };
  }, []);
  useEffect(() => setReady(true), []);
  // Revi needs a free account: limits are per student, not per Wi-Fi network
  const [me, setMe] = useState<boolean | null>(null);
  useEffect(() => {
    const sb = supabase(); if (!sb) { setMe(false); return; }
    sb.auth.getSession().then(({ data }) => setMe(!!data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, ses) => setMe(!!ses)); return () => sub.subscription.unsubscribe();
  }, []);
  const api = useCallback(async (url: string, init: RequestInit = {}) => {
    const tok = (await supabase()?.auth.getSession())?.data.session?.access_token;
    return fetch(url, { ...init, headers: { ...(init.headers || {}), ...(tok ? { authorization: `Bearer ${tok}` } : {}) } });
  }, []);

  // a one-time hello next to the button on paper pages (once per browser)
  useEffect(() => {
    if (!paperId) return; let seen = "1"; try { seen = localStorage.getItem("rv-hello") || ""; } catch { /* private mode */ }
    if (seen) return; const id = setTimeout(() => setNudge(true), 3500); return () => clearTimeout(id);
  }, [paperId]);
  const quiet = () => { setNudge(false); try { localStorage.setItem("rv-hello", "1"); } catch { /* ignore */ } };

  // a paper being read for the first time answers {pending, done, total}: each ask reads a little more
  const [prog, setProg] = useState<{ done: number; total: number } | null>(null);
  const poll = useCallback(async (url: string) => {
    for (let i = 0; i < 80; i++) {
      const r = await api(url); const j = await r.json();
      if (r.status === 401) { setMe(false); setState("idle"); return; }
      if (!r.ok) { setErr(j.error || ""); setState("error"); return; }
      if (j.scan) { setState("scan"); return; }
      if (!j.pending) { setProg(null); setQs(j.questions || []); setState("idle"); return; }
      setProg({ done: j.done || 0, total: j.total || 0 }); await new Promise((res) => setTimeout(res, 700));
    }
    setState("error");
  }, [api]);
  const load = useCallback(async () => {
    setState("loading"); setErr(""); setProg(null);
    try { await poll(`/api/ai?paper=${paperId}`); } catch { setState("error"); }
  }, [paperId, poll]);
  useEffect(() => { if (me && paperId && open && qs === null && state === "idle") load(); }, [me, paperId, open, qs, state, load]);
  const upload = async (list: FileList | null) => {
    const fs = Array.from(list || []).slice(0, 10); if (!fs.length) return;
    const pdf = fs.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (pdf && pdf.size > 4_200_000) { setErr(t.tooBig); setState("error"); return; }
    setState("loading"); setErr(""); setProg(null);
    try {
      const fd = new FormData();
      if (pdf) fd.append("file", pdf, pdf.name); else for (const [i, f] of fs.entries()) fd.append("file", await shrink(f), `page-${i + 1}.jpg`);
      const r = await api("/api/ai/upload", { method: "POST", body: fd }); const j = await r.json();
      if (r.status === 401) { setMe(false); setState("idle"); return; }
      if (!r.ok) { setErr(j.error || ""); setState("error"); return; }
      setUp(j.id); setSt({});
      if (j.pending) { setProg({ done: j.done || 0, total: j.total || 0 }); await poll(`/api/ai?upload=${j.id}`); return; }
      setQs(j.questions || []); setState("idle");
    } catch { setState("error"); }
  };
  const reset = () => { setQs(null); setUp(""); setSt({}); setState("idle"); setErr(""); started.current = ""; };
  const target = paperId ? { paper: paperId } : { upload: up };

  // the page behind stays still while the sheet is open; Esc closes
  useEffect(() => {
    if (!open) return;
    const de = document.documentElement; const prev = de.style.overflow; de.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; addEventListener("keydown", k);
    return () => { de.style.overflow = prev; removeEventListener("keydown", k); };
  }, [open]);

  // phones: the sheet is pulled down to close, from its top or from the content scrolled to the top (sheetDrag)
  const sheetRef = useRef<HTMLElement>(null); const mainRef = useRef<HTMLDivElement>(null);
  const { handle, close } = useSheetDrag(sheetRef, mainRef, () => setOpen(false), open);
  const patch = (k: string, v: St) => setSt((s) => ({ ...s, [k]: { ...s[k], ...v } }));
  // A saved answer comes back whole (JSON). A new one streams in as plain text while the AI writes it, and is shown as
  // it arrives (redrawn at most every 50 ms).
  const solve = async (q: Q): Promise<"go" | "stop"> => { // "stop": signed out or over today's limit, so the rest wait
    patch(q.key, { busy: true, err: "", open: true });
    try {
      const r = await api("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...target, key: q.key }) });
      if (r.status === 401) { setMe(false); patch(q.key, { busy: false }); return "stop"; }
      if ((r.headers.get("content-type") || "").includes("json")) {
        const j = await r.json();
        if (!r.ok || !j.answer) { patch(q.key, { busy: false, err: j.error || t.retry }); return r.status === 429 || r.status === 503 ? "stop" : "go"; }
        patch(q.key, { busy: false, a: j.answer as A, fresh: true }); return "go";
      }
      const rd = r.body!.getReader(); const dec = new TextDecoder(); let md = "", last = 0;
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        md += dec.decode(value, { stream: true });
        if (Date.now() - last > 50) { last = Date.now(); patch(q.key, { busy: false, live: true, a: { md: md.replace(ERR_MARK, "") } }); }
      }
      const broke = md.includes(ERR_MARK); md = md.replace(ERR_MARK, "").trim();
      if (!md) { patch(q.key, { busy: false, live: false, a: undefined, err: t.retry }); return "go"; }
      patch(q.key, { busy: false, live: false, a: { md }, err: broke ? t.cut : "" }); return "go";
    } catch { patch(q.key, { busy: false, live: false, err: t.retry }); return "go"; }
  };
  // The whole paper is answered as soon as Revi opens, like an answer key: three questions at a time, top to bottom
  // (saved answers arrive at once; new ones are written live).
  const all = async () => {
    if (!qs) return; stop.current = false; setRunning(true);
    const todo = qs.filter((q) => !st[q.key]?.a || st[q.key]?.err); let next = 0;
    const lane = async () => { while (!stop.current && next < todo.length) { if ((await solve(todo[next++])) === "stop") stop.current = true; } };
    await Promise.all([lane(), lane(), lane()]);
    setRunning(false);
  };
  const started = useRef("");
  useEffect(() => {
    const k = paperId || up;
    if (open && me && state === "idle" && qs?.length && k && started.current !== k) { started.current = k; void all(); }
  }, [open, me, state, qs, paperId, up]); // eslint-disable-line react-hooks/exhaustive-deps
  const report = (q: Q) => { patch(q.key, { reported: true }); api("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...target, key: q.key, report: true }) }).catch(() => {}); };
  const copy = async (q: Q, a: A) => {
    const body = a.md ?? `${a.answer || ""}${a.steps?.length ? `\n\n${a.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : ""}${a.tip ? `\n\n${a.tip}` : ""}`;
    const txt = `Q${q.n}. ${q.text}\n\n${body}\n\n— Revi on Rewind`;
    try { await navigator.clipboard.writeText(txt); patch(q.key, { copied: true }); setTimeout(() => patch(q.key, { copied: false }), 1600); } catch { /* ignore */ }
  };

  const done = qs ? qs.filter((q) => st[q.key]?.a).length : 0;
  // the whole answer key, for export: this paper's name (or "Your paper"), each question with its answer as shown
  const [exp, setExp] = useState(false);
  useEffect(() => {
    if (!exp) return; const off = (e: PointerEvent) => { if (!(e.target as Element).closest?.(".rv-exp")) setExp(false); };
    document.addEventListener("pointerdown", off); return () => document.removeEventListener("pointerdown", off);
  }, [exp]);
  const keyOf = () => ({ hi: lang === "hi", title: paperId ? document.title.replace(/\s*\|\s*Rewind$/, "").replace(/\s+Question Paper PDF$/i, "").trim() : t.yours,
    qs: (qs || []).map((q) => { const a = st[q.key]?.a || {}; return { n: q.n, text: q.text, marks: q.marks, options: q.options, section: q.section,
      md: a.md ?? `${a.answer || ""}${a.steps?.length ? `\n\n${a.steps.map((x, i) => `${i + 1}. ${x}`).join("\n")}` : ""}${a.tip ? `\n\n> ${a.tip}` : ""}` }; }) });
  const anyBusy = Object.values(st).some((s) => s.busy || s.live);
  const pct = prog && prog.total ? Math.round((prog.done / prog.total) * 100) : 0;

  return (
    <>
      <div className={`rv-dock${paperId ? "" : " any"}${open ? " hid" : ""}${away && !nudge ? " away" : ""}`}>
        {nudge && !open && <div className="rv-nudge" role="status"><button type="button" onClick={() => { quiet(); setOpen(true); }}>{t.nudge}</button><button type="button" className="rv-nudge-x" aria-label={t.nudgeX} onClick={quiet}>{X}</button></div>}
        <button type="button" className="rv-fab" aria-label={paperId ? t.fabPaper : t.fabAny} title={paperId ? t.fabPaper : t.fabAny} aria-haspopup="dialog" aria-expanded={open} onClick={() => { quiet(); setOpen(true); }}>
          <ReviMark size={56} mode={anyBusy || state === "loading" ? "think" : "still"} /><span className="rv-fab-tag">Revi</span>
        </button>
      </div>
      {ready && open && createPortal(
        <div className="rv-wrap" onClick={close}>
          <section ref={sheetRef} className="rv-sheet" role="dialog" aria-modal="true" aria-labelledby="rv-h" onClick={(e) => e.stopPropagation()}>
            <div className="rv-top" {...handle}>
            <div className="rv-pull" aria-hidden="true"><span className="rv-grip" /></div>
            <header className="rv-head">
              <div><h2 id="rv-h">Revi</h2><span>{t.who}</span></div>
              <button type="button" className="rv-x" aria-label={t.close} onClick={close}>{X}</button>
            </header>
            </div>

            {me && state === "idle" && qs && qs.length > 0 && <div className="rv-bar">
              <div className="rv-count"><b>{running ? t.answering(done, qs.length) : done === qs.length ? t.allDone(qs.length) : t.answered(done, qs.length)}</b><span className="rv-track"><i style={{ width: `${(done / qs.length) * 100}%` }} /></span></div>
              {running ? <button type="button" className="rv-link" onClick={() => { stop.current = true; }}>{t.pause}</button>
                : done < qs.length ? <button type="button" className="rv-link" onClick={all}>{t.cont}</button>
                : <div className="rv-exp">
                  <button type="button" className="rv-exp-btn" aria-haspopup="menu" aria-expanded={exp} onClick={() => setExp((x) => !x)}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>{t.export}</button>
                  {exp && <div className="rv-exp-menu" role="menu" aria-label={t.export} onKeyDown={(e) => { if (e.key === "Escape") setExp(false); }}>
                    {([["pdf", t.fmt.pdf, ".pdf", "M7 3h7l5 5v13H7zM14 3v5h5"], ["word", t.fmt.word, ".docx", "M7 3h7l5 5v13H7zM14 3v5h5M9.5 12l1.2 5 1.3-4 1.3 4 1.2-5"], ["text", t.fmt.text, ".txt", "M7 3h7l5 5v13H7zM14 3v5h5M10 12h6M10 15h6M10 18h4"]] as const).map(([k, l, ext, d]) =>
                      <button key={k} type="button" role="menuitem" onClick={() => { setExp(false); void exportKey(keyOf(), k); }}>
                        <span className="rv-exp-ico" aria-hidden><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg></span>
                        <span className="rv-exp-t">{l}</span><span className="rv-exp-x">{ext}</span>
                      </button>)}
                  </div>}
                </div>}
            </div>}

            <div className="rv-main" ref={mainRef}>
              {me === false && <div className="rv-hello">
                <ReviMark size={84} tile={false} />
                <h3>{t.signT}</h3><p>{t.signS}</p>
                <div className="rv-pick">
                  <a className="rv-btn big" href={`/account?mode=signin&next=${encodeURIComponent(typeof location !== "undefined" ? location.pathname : "/")}`}>{t.signIn}</a>
                  <a className="rv-btn big ghost" href={`/account?mode=signup&next=${encodeURIComponent(typeof location !== "undefined" ? location.pathname : "/")}`}>{t.signUp}</a>
                </div>
              </div>}
              {me !== false && <>
              {state === "loading" && <div className="rv-read">
                <ReviMark size={84} mode="think" tile={false} />
                <b>{paperId ? t.readingPaper : t.readingYours}</b>
                <div className="rv-tapebar" aria-hidden="true"><i style={{ width: prog?.total ? `${Math.max(6, pct)}%` : undefined }} className={prog?.total ? "" : "loop"} /></div>
                <small>{prog && prog.total > 1 ? `${t.page(Math.min(prog.done + 1, prog.total), prog.total)} · ` : ""}{t.firstTime}</small>
              </div>}

              {/* upload your own paper: one quiet drop area, the camera as a second choice */}
              {!paperId && me && state === "idle" && qs === null && <div className="rv-hello rv-start">
                {/* the glow eases in: a still copy on top fades away over a couple of seconds, so it never starts with a jump */}
                <span className="rv-ease"><ReviMark size={68} mode="think" tile={false} /><ReviMark size={68} tile={false} /></span>
                <h3>{t.hello}</h3><p>{t.helloS}</p>
                {/* the same pieces as the Upload page: a dashed card with the yellow upload tile, then the camera */}
                <button type="button" className="rv-drop" onClick={() => fileIn.current?.click()}>
                  <span className="rv-drop-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M6 10l6-6 6 6" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg></span>
                  <b>{t.pick}</b><small>{t.tips.join(" · ")}</small></button>
                <button type="button" className="rv-cam" onClick={() => camIn.current?.click()}>{Cam}{t.cam}</button>
                <input ref={fileIn} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
                <input ref={camIn} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
              </div>}

              {state === "scan" && <div className="rv-note"><ReviMark size={72} tile={false} />{t.scan}</div>}
              {state === "error" && <div className="rv-note"><ReviMark size={72} tile={false} />{err || t.retry}<button type="button" className="rv-btn ghost" onClick={paperId ? load : reset}>{t.retry}</button></div>}
              {state === "idle" && qs && !qs.length && <div className="rv-note"><ReviMark size={72} tile={false} />{t.none}</div>}

              {state === "idle" && qs && qs.length > 0 && <ol className="rv-sheetlist">{qs.map((q, i) => { const s = st[q.key] || {}; const head = i === 0 || qs[i - 1].section !== q.section; return (
                <li key={q.key} className="rv-q">
                  {head && q.section && <h3 className="rv-sec">{q.section}</h3>}
                  <div className="rv-qrow">
                    <span className="rv-n">Q{q.n.replace(/^Q\.?\s*/i, "")}</span>
                    <div className="rv-qmain">
                      <p className="rv-qt">{qText(q)}</p>
                      {q.options?.length ? <ol className={ownLabels(q.options) ? "rv-opts own" : "rv-opts"} type="a">{q.options.map((o, k) => <li key={k}>{optText(o, k)}</li>)}</ol> : null}
                      <div className="rv-qfoot">
                        {q.marks ? <span className="rv-meta">{t.marks(q.marks)}</span> : null}{q.figure && <span className="rv-meta">{t.fig}</span>}
                      </div>
                      {s.busy && <div className="rv-ans"><span className="rv-lbl">{t.ans}</span><p className="rv-mdwait" aria-label={t.busy}><i /><i /><i /></p></div>}
                      {s.a && <div className={`rv-ans${s.live ? " live" : ""}`} aria-live={s.live ? "polite" : undefined}>
                        <span className="rv-lbl">{t.ans}</span>
                        {s.a.md !== undefined ? <Md text={s.a.md} /> : <>
                          <Md text={s.a.answer || ""} reveal={s.fresh} />
                          {!!s.a.steps?.length && <div className="rv-work"><span className="rv-lbl">{t.how}</span><ol className="rv-steps">{s.a.steps.map((x, k) => <li key={k}><Md text={x} reveal={s.fresh} from={4 + k} /></li>)}</ol></div>}
                          {s.a.tip && <aside className="rv-tip"><b>{t.tip}</b><Md text={s.a.tip.replace(/^\s*(remember|tip|note|याद रखें)\s*[:\-–—]\s*/i, "")} /></aside>}
                        </>}
                        {!s.live && <div className="rv-acts">
                          <button type="button" onClick={() => copy(q, s.a!)}>{s.copied ? t.copied : t.copy}</button>
                          <button type="button" disabled={s.reported} onClick={() => report(q)}>{s.reported ? t.reported : t.report}</button>
                        </div>}
                      </div>}
                      {s.err && !s.busy && !s.live && <p className="rv-err">{s.err} <button type="button" className="rv-link" onClick={() => void solve(q)}>{t.retry}</button></p>}
                    </div>
                  </div>
                </li>); })}</ol>}

              {!paperId && state === "idle" && qs && <button type="button" className="rv-btn ghost rv-again" onClick={reset}>{t.another}</button>}
              </>}
            </div>
            <footer className="rv-foot">{t.foot}</footer>
          </section>
        </div>, document.body)}
    </>
  );
}
