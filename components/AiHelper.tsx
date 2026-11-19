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
  en: { btn: "Ask AI about this paper", title: "AI answers", sub: "Step-by-step answers to this paper's questions", all: "Answer all", stop: "Stop", show: "Show answer", hide: "Hide answer", thinking: "Thinking…", steps: "Steps", tip: "Remember", report: "Wrong answer?", reported: "Thanks — we'll look at it", warn: "Made by AI. It can be wrong — check with your book or teacher.", loading: "Reading the paper…", scan: "This paper is a scanned image, so the AI can't read its questions yet. Reading scanned papers is coming soon.", none: "The AI couldn't find questions in this paper.", retry: "Try again", fig: "Has a diagram", close: "Close", marks: (n: number) => `${n} mark${n === 1 ? "" : "s"}` },
  hi: { btn: "इस पेपर के बारे में AI से पूछें", title: "AI उत्तर", sub: "इस पेपर के प्रश्नों के स्टेप-बाय-स्टेप उत्तर", all: "सबके उत्तर", stop: "रोकें", show: "उत्तर देखें", hide: "उत्तर छिपाएँ", thinking: "सोच रहा है…", steps: "स्टेप्स", tip: "याद रखें", report: "उत्तर गलत है?", reported: "धन्यवाद — हम देखेंगे", warn: "AI से बना है। गलत हो सकता है — किताब या टीचर से मिलान करें।", loading: "पेपर पढ़ रहे हैं…", scan: "यह पेपर स्कैन की हुई फ़ोटो है, इसलिए AI अभी इसके प्रश्न नहीं पढ़ सकता। जल्द आएगा।", none: "AI को इस पेपर में प्रश्न नहीं मिले।", retry: "फिर कोशिश करें", fig: "चित्र वाला प्रश्न", close: "बंद करें", marks: (n: number) => `${n} अंक` },
};

const Spark = ({ s = 24 }: { s?: number }) => <svg viewBox="0 0 24 24" width={s} height={s} fill="currentColor" aria-hidden="true"><path d="M12 2.5c.5 3.9 2.6 6.9 6.6 7.8l2.9.6-2.9.6c-4 .9-6.1 3.9-6.6 7.8-.5-3.9-2.6-6.9-6.6-7.8L2.5 10.9l2.9-.6c4-.9 6.1-3.9 6.6-7.8z" /><path d="M19 15.5c.2 1.6 1.1 2.7 2.7 3-1.6.3-2.5 1.4-2.7 3-.2-1.6-1.1-2.7-2.7-3 1.6-.3 2.5-1.4 2.7-3z" opacity=".7" /></svg>;
const X = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;

export default function AiHelper({ paperId, lang, label }: { paperId: string; lang: Lang; label: string }) {
  const t = T[lang]; const [open, setOpen] = useState(false); const [ready, setReady] = useState(false);
  const [qs, setQs] = useState<Q[] | null>(null); const [state, setState] = useState<"idle" | "loading" | "scan" | "error">("idle"); const [err, setErr] = useState("");
  const [st, setSt] = useState<Record<string, St>>({}); const [running, setRunning] = useState(false); const stop = useRef(false);
  useEffect(() => setReady(true), []);

  const load = useCallback(async () => {
    setState("loading"); setErr("");
    try {
      const r = await fetch(`/api/ai?paper=${paperId}`); const j = await r.json();
      if (!r.ok) { setErr(j.error || ""); setState("error"); return; }
      if (j.scan) { setState("scan"); return; }
      setQs(j.questions || []); setState("idle");
    } catch { setState("error"); }
  }, [paperId]);
  useEffect(() => { if (open && qs === null && state === "idle") load(); }, [open, qs, state, load]);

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
      const r = await fetch("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ paper: paperId, key: q.key }) });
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
  const report = async (q: Q) => { patch(q.key, { reported: true }); fetch("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ paper: paperId, key: q.key, report: true }) }).catch(() => {}); };

  return (
    <>
      <button type="button" className={`ai-fab${open ? " on" : ""}`} aria-label={t.btn} title={t.btn} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Spark /></button>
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
              {state === "loading" && <p className="ai-note"><span className="ai-dots" />{t.loading}</p>}
              {state === "scan" && <p className="ai-note">{t.scan}</p>}
              {state === "error" && <div className="ai-note">{err || t.retry}<button type="button" className="ai-link" onClick={load}>{t.retry}</button></div>}
              {state === "idle" && qs && !qs.length && <p className="ai-note">{t.none}</p>}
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
