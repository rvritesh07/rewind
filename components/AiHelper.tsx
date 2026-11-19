"use client";
// The floating AI circle on paper pages: opens a panel with the paper's questions; tap one (or "Answer all") for a
// step-by-step answer. Answers are made once by free open models and saved, so most open instantly.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Lang } from "@/lib/i18n";

type Q = { key: string; n: string; text: string; marks?: number; options?: string[]; figure?: boolean; section?: string };
type A = { answer: string; steps: string[]; tip: string };
type St = { a?: A; busy?: boolean; err?: string; open?: boolean; reported?: boolean };

const T = {
  en: { btn: "Ask AI about this paper", btnAny: "Ask AI — answers to any question paper", title: "AI answers", sub: "Step-by-step answers to this paper's questions", all: "Answer all", stop: "Stop", show: "Show answer", hide: "Hide answer", thinking: "Thinking…", steps: "Steps", tip: "Remember", report: "Wrong answer?", reported: "Thanks — we'll look at it", warn: "Made by AI. It can be wrong — check with your book or teacher.", loading: "Reading the paper… the first time can take a minute", scan: "This paper has no file the AI can read.", none: "The AI couldn't find questions in this paper.", retry: "Try again", fig: "Has a diagram", close: "Close", part: (a: number, b: number) => `Reading part ${a} of ${b}`, upT: "Get answers to any question paper", upS: "Take clear photos of each page (up to 10), or choose a PDF. The AI reads the questions, then answers them step by step.", upBtn: "Choose photos or PDF", upCam: "Take a photo", reading: "Reading your paper… this can take a minute", another: "Upload another paper", tooBig: "That PDF is too big — try photos of the pages instead.", marks: (n: number) => `${n} mark${n === 1 ? "" : "s"}` },
  hi: { btn: "इस पेपर के बारे में AI से पूछें", btnAny: "AI से पूछें — किसी भी प्रश्न पत्र के उत्तर", title: "AI उत्तर", sub: "इस पेपर के प्रश्नों के स्टेप-बाय-स्टेप उत्तर", all: "सबके उत्तर", stop: "रोकें", show: "उत्तर देखें", hide: "उत्तर छिपाएँ", thinking: "सोच रहा है…", steps: "स्टेप्स", tip: "याद रखें", report: "उत्तर गलत है?", reported: "धन्यवाद — हम देखेंगे", warn: "AI से बना है। गलत हो सकता है — किताब या टीचर से मिलान करें।", loading: "पेपर पढ़ रहे हैं… पहली बार एक मिनट लग सकता है", scan: "इस पेपर में AI के पढ़ने लायक फ़ाइल नहीं है।", none: "AI को इस पेपर में प्रश्न नहीं मिले।", retry: "फिर कोशिश करें", fig: "चित्र वाला प्रश्न", close: "बंद करें", part: (a: number, b: number) => `भाग ${a} / ${b} पढ़ रहे हैं`, upT: "किसी भी प्रश्न पत्र के उत्तर पाएँ", upS: "हर पेज की साफ़ फ़ोटो लें (10 तक), या PDF चुनें। AI प्रश्न पढ़कर स्टेप-बाय-स्टेप उत्तर देगा।", upBtn: "फ़ोटो या PDF चुनें", upCam: "फ़ोटो खींचें", reading: "आपका पेपर पढ़ रहे हैं… एक मिनट लग सकता है", another: "दूसरा पेपर अपलोड करें", tooBig: "PDF बहुत बड़ी है — पेजों की फ़ोटो डालें।", marks: (n: number) => `${n} अंक` },
};

const Spark = ({ s = 24 }: { s?: number }) => <svg viewBox="0 0 24 24" width={s} height={s} fill="currentColor" aria-hidden="true"><path d="M12 2.5c.5 3.9 2.6 6.9 6.6 7.8l2.9.6-2.9.6c-4 .9-6.1 3.9-6.6 7.8-.5-3.9-2.6-6.9-6.6-7.8L2.5 10.9l2.9-.6c4-.9 6.1-3.9 6.6-7.8z" /><path d="M19 15.5c.2 1.6 1.1 2.7 2.7 3-1.6.3-2.5 1.4-2.7 3-.2-1.6-1.1-2.7-2.7-3 1.6-.3 2.5-1.4 2.7-3z" opacity=".7" /></svg>;
const X = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;

// Photos are shrunk in the browser first, so a whole paper fits in one upload.
async function shrink(f: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(f); const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b || f), "image/jpeg", 0.8));
  } catch { return f; }
}

/** paperId: answers for that paper. Without it: the student uploads their own paper first. */
export default function AiHelper({ paperId, lang, label }: { paperId?: string; lang: Lang; label: string }) {
  const t = T[lang]; const [open, setOpen] = useState(false); const [ready, setReady] = useState(false);
  const [qs, setQs] = useState<Q[] | null>(null); const [state, setState] = useState<"idle" | "loading" | "scan" | "error">("idle"); const [err, setErr] = useState("");
  const [st, setSt] = useState<Record<string, St>>({}); const [up, setUp] = useState(""); const fileIn = useRef<HTMLInputElement>(null); const camIn = useRef<HTMLInputElement>(null); const [running, setRunning] = useState(false); const stop = useRef(false);
  useEffect(() => setReady(true), []);

  // a paper being read for the first time answers {pending, done, total}: each ask reads a little more
  const [prog, setProg] = useState<{ done: number; total: number } | null>(null);
  const poll = useCallback(async (url: string) => {
    for (let i = 0; i < 80; i++) {
      const r = await fetch(url); const j = await r.json();
      if (!r.ok) { setErr(j.error || ""); setState("error"); return; }
      if (j.scan) { setState("scan"); return; }
      if (!j.pending) { setProg(null); setQs(j.questions || []); setState("idle"); return; }
      setProg({ done: j.done || 0, total: j.total || 0 }); await new Promise((res) => setTimeout(res, 700));
    }
    setState("error");
  }, []);
  const load = useCallback(async () => {
    setState("loading"); setErr(""); setProg(null);
    try { await poll(`/api/ai?paper=${paperId}`); } catch { setState("error"); }
  }, [paperId, poll]);
  useEffect(() => { if (paperId && open && qs === null && state === "idle") load(); }, [paperId, open, qs, state, load]);
  const upload = async (list: FileList | null) => {
    const fs = Array.from(list || []).slice(0, 10); if (!fs.length) return;
    const pdf = fs.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (pdf && pdf.size > 4_200_000) { setErr(t.tooBig); setState("error"); return; }
    setState("loading"); setErr("");
    try {
      const fd = new FormData();
      if (pdf) fd.append("file", pdf, pdf.name); else for (const [i, f] of fs.entries()) fd.append("file", await shrink(f), `page-${i + 1}.jpg`);
      const r = await fetch("/api/ai/upload", { method: "POST", body: fd }); const j = await r.json();
      if (!r.ok) { setErr(j.error || ""); setState("error"); return; }
      setUp(j.id); setSt({});
      if (j.pending) { setProg({ done: j.done || 0, total: j.total || 0 }); await poll(`/api/ai?upload=${j.id}`); return; }
      setQs(j.questions || []); setState("idle");
    } catch { setState("error"); }
  };
  const reset = () => { setQs(null); setUp(""); setSt({}); setState("idle"); setErr(""); };
  const target = paperId ? { paper: paperId } : { upload: up };

  // the page behind stays still while the panel is open; Esc closes
  useEffect(() => {
    if (!open) return;
    const de = document.documentElement; const prev = de.style.overflow; de.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; addEventListener("keydown", k);
    return () => { de.style.overflow = prev; removeEventListener("keydown", k); };
  }, [open]);

  const patch = (k: string, v: St) => setSt((s) => ({ ...s, [k]: { ...s[k], ...v } }));
  const solve = async (q: Q): Promise<boolean> => {
    patch(q.key, { busy: true, err: "", open: true });
    try {
      const r = await fetch("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...target, key: q.key }) });
      const j = await r.json();
      if (!r.ok || !j.answer) { patch(q.key, { busy: false, err: j.error || t.retry }); return r.status !== 429 && r.status !== 503; }
      patch(q.key, { busy: false, a: j.answer as A }); return true;
    } catch { patch(q.key, { busy: false, err: t.retry }); return false; }
  };
  const toggle = (q: Q) => { const s = st[q.key]; if (s?.a) patch(q.key, { open: !s.open }); else if (!s?.busy) solve(q); };
  const all = async () => {
    if (!qs) return; stop.current = false; setRunning(true);
    for (const q of qs) { if (stop.current) break; if (st[q.key]?.a) { patch(q.key, { open: true }); continue; } if (!(await solve(q))) break; }
    setRunning(false);
  };
  const report = async (q: Q) => { patch(q.key, { reported: true }); fetch("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...target, key: q.key, report: true }) }).catch(() => {}); };

  return (
    <>
      <button type="button" className={`ai-fab${paperId ? "" : " any"}${open ? " on" : ""}`} aria-label={paperId ? t.btn : t.btnAny} title={paperId ? t.btn : t.btnAny} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Spark /></button>
      {ready && open && createPortal(
        <div className="ai-wrap" onClick={() => setOpen(false)}>
          <div className="ai-panel" role="dialog" aria-modal="true" aria-labelledby="ai-h" onClick={(e) => e.stopPropagation()}>
            <header className="ai-top">
              <span className="ai-badge"><Spark s={18} /></span>
              <div><b id="ai-h">{t.title}</b><small>{label}</small></div>
              <button type="button" className="ai-x" aria-label={t.close} onClick={() => setOpen(false)} autoFocus>{X}</button>
            </header>
            <p className="ai-warn">{t.warn}</p>
            <div className="ai-body">
              {state === "loading" && <p className="ai-note"><span className="ai-dots" />{paperId ? t.loading : t.reading}{prog && prog.total > 1 ? <small className="ai-prog">{t.part(Math.min(prog.done + 1, prog.total), prog.total)}</small> : null}</p>}
              {!paperId && state === "idle" && qs === null && <div className="ai-up">
                <span className="ai-up-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m0 0-5 5m5-5 5 5M5 20h14" /></svg></span>
                <b>{t.upT}</b><p>{t.upS}</p>
                <button type="button" className="ai-all" onClick={() => fileIn.current?.click()}>{t.upBtn}</button>
                <button type="button" className="ai-link" onClick={() => camIn.current?.click()}>{t.upCam}</button>
                <input ref={fileIn} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
                <input ref={camIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
              </div>}
              {state === "scan" && <p className="ai-note">{t.scan}</p>}
              {state === "error" && <div className="ai-note">{err || t.retry}<button type="button" className="ai-link" onClick={paperId ? load : reset}>{t.retry}</button></div>}
              {state === "idle" && qs && !qs.length && <p className="ai-note">{t.none}</p>}
              {!paperId && state === "idle" && qs && <button type="button" className="ai-link ai-again" onClick={reset}>{t.another}</button>}
              {state === "idle" && qs && qs.length > 0 && <>
                <div className="ai-bar"><span>{t.sub}</span>
                  {running ? <button type="button" className="ai-all" onClick={() => { stop.current = true; }}>{t.stop}</button>
                    : <button type="button" className="ai-all" onClick={all}><Spark s={15} />{t.all}</button>}</div>
                <ol className="ai-qs">{qs.map((q, i) => { const s = st[q.key] || {}; const head = i === 0 || qs[i - 1].section !== q.section; return (
                  <li key={q.key}>
                    {head && q.section && <h3 className="ai-sec">{q.section}</h3>}
                    <div className="ai-q">
                      <div className="ai-qh"><span className="ai-n">Q{q.n.replace(/^Q/i, "")}</span>{q.marks ? <small>{t.marks(q.marks)}</small> : null}{q.figure && <small className="ai-fig">{t.fig}</small>}</div>
                      <p className="ai-qt">{q.text}</p>
                      {q.options?.length ? <ol className="ai-opts" type="a">{q.options.map((o, k) => <li key={k}>{o}</li>)}</ol> : null}
                      <button type="button" className={`ai-show${s.a && s.open ? " open" : ""}`} disabled={s.busy} onClick={() => toggle(q)}>{s.busy ? <><span className="ai-dots" />{t.thinking}</> : s.a && s.open ? t.hide : <><Spark s={14} />{t.show}</>}</button>
                      {s.err && !s.busy && <p className="ai-err">{s.err}</p>}
                      {s.a && s.open && <div className="ai-ans">
                        <p className="ai-final">{s.a.answer}</p>
                        {s.a.steps.length > 0 && <><b className="ai-lbl">{t.steps}</b><ol className="ai-steps">{s.a.steps.map((x, k) => <li key={k}>{x}</li>)}</ol></>}
                        {s.a.tip && <p className="ai-tip"><b>{t.tip}:</b> {s.a.tip}</p>}
                        <button type="button" className="ai-rep" disabled={s.reported} onClick={() => report(q)}>{s.reported ? t.reported : t.report}</button>
                      </div>}
                    </div>
                  </li>); })}</ol>
              </>}
            </div>
          </div>
        </div>, document.body)}
    </>
  );
}
