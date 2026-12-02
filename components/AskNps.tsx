"use client";
// On a student's 3rd visit (a visit = a new browser session), once they've been on a page for 20 seconds: "How likely
// are you to recommend Rewind to a friend?" 0–10, then one optional line. Asked once; closing it asks again in 30 days.
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { authHeader } from "./feedbackSend";
import "./feedback.css";

const T = {
  en: { q: "How likely are you to recommend Rewind to a friend?", lo: "Not likely", hi: "Very likely", more: "What's one thing we should make better?", why: "What do you like most?", send: "Send", skip: "Skip", thanks: "Thank you! We read every answer.", close: "Close" },
  hi: { q: "आप Rewind को किसी दोस्त को सुझाएँगे, इसकी कितनी संभावना है?", lo: "बिल्कुल नहीं", hi: "ज़रूर", more: "हमें कौन सी एक चीज़ बेहतर करनी चाहिए?", why: "आपको सबसे अच्छा क्या लगा?", send: "भेजें", skip: "छोड़ें", thanks: "धन्यवाद! हम हर जवाब पढ़ते हैं।", close: "बंद करें" },
};
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

export default function AskNps({ lang }: { lang: Lang }) {
  const t = T[lang === "hi" ? "hi" : "en"];
  const [step, setStep] = useState<"" | "score" | "note" | "done">(""); const [score, setScore] = useState(-1); const [note, setNote] = useState("");
  useEffect(() => {
    if (/^\/(admin|account|plus)/.test(location.pathname) || get("rw_nps") === "done" || Number(get("rw_nps_off") || 0) > Date.now()) return;
    let visits = Number(get("rw_visits") || 0);
    try { if (!sessionStorage.getItem("rw_seen")) { sessionStorage.setItem("rw_seen", "1"); visits++; put("rw_visits", String(visits)); } } catch { return; }
    if (visits < 3) return;
    const id = setTimeout(() => { if (!document.querySelector(".fbk")) setStep("score"); }, 20_000); // never over another card
    return () => clearTimeout(id);
  }, []);
  useEffect(() => { if (step !== "done") return; const id = setTimeout(() => setStep(""), 2600); return () => clearTimeout(id); }, [step]);
  const send = (n = "") => {
    put("rw_nps", "done"); setStep("done");
    void authHeader().then((h) => fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify({ kind: "nps", score, note: n }) })).catch(() => {});
  };
  if (!step) return null;
  return (
    <div className="fbk" role="dialog" aria-label={t.q}>
      <button type="button" className="fbk-x" aria-label={t.close} onClick={() => { if (step === "score") put("rw_nps_off", String(Date.now() + 30 * 86400_000)); else if (step === "note") send(); setStep(""); }}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
      {step === "score" && <><h3>{t.q}</h3>
        <div className="fbk-nps">{Array.from({ length: 11 }, (_, i) => <button key={i} type="button" aria-pressed={score === i} onClick={() => { setScore(i); setStep("note"); }}>{i}</button>)}</div>
        <div className="fbk-ends"><span>{t.lo}</span><span>{t.hi}</span></div></>}
      {step === "note" && <form onSubmit={(e) => { e.preventDefault(); send(note); }}>
        <h3>{score >= 9 ? t.why : t.more}</h3>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} aria-label={score >= 9 ? t.why : t.more} autoFocus />
        <button className="fbk-send" type="submit">{note.trim() ? t.send : t.skip}</button>
      </form>}
      {step === "done" && <p className="fbk-done" role="status">{t.thanks}</p>}
    </div>
  );
}
