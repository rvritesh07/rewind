"use client";
// 1–5 stars for Rewind. Asked right after a 👍 on a download (PaperFeedback), on a 3rd visit for those who never got that
// far, or whenever someone taps "Rate Rewind" (home page). The first tap is saved on its own; then one more tap says why.
// 1 to 3 stars: the reasons come alone, and the tap on one saves it (every low rating used to be closed at the form); only
// then is there a box to say more. Tapping another star corrects a slip. A low rating that couldn't find its paper is
// offered the request form. Closing it unrated asks again in 30 days.
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { sfx } from "@/lib/sound";
import { STAR_BAD, STAR_GOOD } from "@/lib/feedbackTable";
import { authHeader } from "./feedbackSend";
import Link from "./Link";
import "./feedback.css";

const T = {
  en: { q: "How is Rewind working for you?", lo: "Poor", hi: "Great", stars: (n: number) => `${n} out of 5 stars`, good: "What do you like most?", bad: "Sorry about that. What went wrong?", tap: "One tap is enough. Wrong star? Just tap the right one.", more: "Thank you. Tell us a bit more so we can fix it (optional)", what: "What happened? Even one line helps", note: "In your own words (optional)", show: "Rewind may show my words and first name on its home page",
    send: "Send", thanks: "Thank you. We read every answer.", ask: "Ask for the paper you need and we'll look for it.", req: "Request a paper", close: "Close", why: { ...STAR_GOOD, ...STAR_BAD } as Record<string, string> },
  hi: { q: "Rewind आपको कैसा लग रहा है?", lo: "खराब", hi: "बहुत अच्छा", stars: (n: number) => `5 में से ${n} स्टार`, good: "सबसे अच्छा क्या लगा?", bad: "माफ़ कीजिए। क्या दिक्कत हुई?", tap: "बस एक टैप काफ़ी है। गलत स्टार दब गया? सही वाला दबाइए।", more: "धन्यवाद। थोड़ा और बताइए, ताकि हम इसे ठीक कर सकें (वैकल्पिक)", what: "क्या हुआ? एक लाइन भी काफ़ी है", note: "अपने शब्दों में लिखें (वैकल्पिक)", show: "Rewind मेरे शब्द और पहला नाम अपने होम पेज पर दिखा सकता है",
    send: "भेजें", thanks: "धन्यवाद। हम हर जवाब पढ़ते हैं।", ask: "जो पेपर चाहिए वह बताइए, हम उसे ढूँढेंगे।", req: "पेपर माँगें", close: "बंद करें",
    why: { fast: "पेपर जल्दी मिला", clear: "साफ़ पेपर", easy: "इस्तेमाल आसान", free: "मुफ़्त है", nopaper: "पेपर नहीं मिला", unclear: "पेपर साफ़ नहीं", slow: "धीमा या खुलता नहीं", hard: "इस्तेमाल मुश्किल", limit: "रोज़ की लिमिट", other: "कुछ और" } as Record<string, string> },
};
/** Picks it, or unpicks it. */
export const toggle = (l: string[], k: string) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]);
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
/** Not rated yet, and not closed in the last 30 days. */
export const mayAskRating = () => get("rw_star") !== "done" && Number(get("rw_star_off") || 0) < Date.now();
export const Star = ({ on, size = 22 }: { on: boolean; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={on ? "star on" : "star"}><path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z" strokeWidth="1.6" strokeLinejoin="round" /></svg>;

export default function AskRating({ lang }: { lang: Lang }) {
  const t = T[lang === "hi" ? "hi" : "en"];
  const [step, setStep] = useState<"" | "stars" | "why" | "done">(""); const [score, setScore] = useState(0);
  const [reasons, setReasons] = useState<string[]>([]); const [note, setNote] = useState(""); const [show, setShow] = useState(false);
  const key = useRef(""); const since = useRef(0); const path = usePathname();
  useEffect(() => {
    const open = () => { key.current = crypto.randomUUID(); setScore(0); setReasons([]); setNote(""); setShow(false); setStep("stars"); };
    addEventListener("rw:rate", open);
    let id = 0;
    if (mayAskRating()) {
      let visits = Number(get("rw_visits") || 0);
      try { if (!sessionStorage.getItem("rw_seen")) { sessionStorage.setItem("rw_seen", "1"); visits++; put("rw_visits", String(visits)); } } catch { visits = 0; }
      if (visits >= 3) id = window.setTimeout(() => { if (!document.querySelector(".fbk") && mayAskRating()) open(); }, 20_000); // never over another card
    }
    return () => { clearTimeout(id); removeEventListener("rw:rate", open); };
  }, []);
  const send = (s: number, more = {}) => {
    put("rw_star", "done");
    const body = JSON.stringify({ kind: "star", k: key.current, score: s, ...more });
    void authHeader().then((h) => fetch("/api/feedback", { method: "POST", keepalive: true, headers: { "content-type": "application/json", ...h }, body })).catch(() => {});
  };
  const request = reasons.includes("nopaper") && score < 4;
  useEffect(() => { if (step !== "done" || request) return; const id = setTimeout(() => setStep(""), 2600); return () => clearTimeout(id); }, [step, request]);
  if (!step || /^\/(admin|account|plus)/.test(path)) return null; // never over paying: it waits for the next page
  const low = score < 4, why = Object.keys(low ? STAR_BAD : STAR_GOOD);
  const pick = (k: string) => { if (low && Date.now() - since.current < 400) return; /* a double tap on a star lands on a reason */ const r = toggle(reasons, k); setReasons(r); if (low && r.length) { send(score, { reason: r }); sfx("ok"); } };
  const hint = low ? (reasons.includes("other") ? t.what : t.more) : t.note;
  return (
    <div className="fbk" role="dialog" aria-label={t.q}>
      <button type="button" className="fbk-x" aria-label={t.close} onClick={() => { if (step === "stars") put("rw_star_off", String(Date.now() + 30 * 86400_000)); setStep(""); }}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
      {(step === "stars" || step === "why") && <>
        <h3>{step === "stars" ? t.q : low ? t.bad : t.good}</h3>
        <div className={`fbk-stars${step === "why" ? " sm" : ""}`}>{[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" aria-label={t.stars(i)} aria-pressed={score === i}
          onClick={() => { if ((i > 3) !== (score > 3)) setReasons([]); setScore(i); since.current = Date.now(); setStep("why"); send(i); sfx("ok"); }}><Star on={i <= score} size={step === "stars" ? 34 : 24} /></button>)}</div>
        {step === "stars" && <div className="fbk-ends"><span>{t.lo}</span><span>{t.hi}</span></div>}
      </>}
      {step === "why" && <form className={low ? "low" : undefined} onSubmit={(e) => { e.preventDefault(); send(score, { reason: reasons, note, show: show && !low }); sfx("ok"); setStep("done"); }}>
        {low && !reasons.length && <p className="fbk-ask">{t.tap}</p>}
        <div className="fbk-row chips">{why.map((k) => <button key={k} type="button" aria-pressed={reasons.includes(k)} onClick={() => pick(k)}>{t.why[k]}</button>)}</div>
        {(!low || reasons.length > 0) && <><textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} placeholder={hint} aria-label={hint} />
        {!low && note.trim() && <label className="fbk-show"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />{t.show}</label>}
        <button className="fbk-send" type="submit">{t.send}</button></>}
      </form>}
      {step === "done" && <div role="status"><p className="fbk-done">{t.thanks}</p>
        {request && <><p className="fbk-ask" style={{ marginTop: 6 }}>{t.ask}</p><Link className="fbk-send" href="/request" onClick={() => setStep("")}>{t.req}</Link></>}</div>}
    </div>
  );
}

/** "Rate Rewind": opens the stars any time. */
export const RateButton = ({ hi }: { hi: boolean }) => <button type="button" className="rw-btn line" onClick={() => dispatchEvent(new Event("rw:rate"))}>{hi ? "Rewind को रेट करें" : "Rate Rewind"}</button>;
