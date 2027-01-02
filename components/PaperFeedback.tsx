"use client";
// After a download, "now what?": where the file went, the nearest other year, sharing it, and "Was this the right paper?"
// 👍 / 👎 (once per paper per device; not for a week after it's closed). A 👎 asks what was wrong in one more tap. A 👍 is
// the moment Rewind just helped: the first one asks for stars (AskRating), later ones at most once a week for support (never someone on Plus).
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { authHeader } from "./feedbackSend";
import { sfx } from "@/lib/sound";
import { mayAskRating, toggle } from "./AskRating";
import { plusHere } from "@/lib/plusClient";
import { PLANS, PLUS_ON } from "@/lib/site";
import { track } from "@/lib/track";
import { openNotify, pushOn, pushSupported } from "@/lib/push";
import type { ShareData } from "@/lib/share";
import Doodle from "./Doodle";
import Link from "./Link";
import ShareButton from "./ShareButton";
import "./feedback.css";

const T = {
  en: { got: "Your paper is downloading", where: "You'll find it in your Downloads folder.", open: (y: number) => `Open ${y} paper`, share: "Share with class", tell: "Tell me when new papers arrive", glad: "Glad it helped.", ask: "Rewind is free, and Ritesh keeps it running alone. If you can, help keep it free for the next student.", give: `Support with ₹${PLANS[0].price}`, later: "Not now", q: "Was this the right paper?", what: "What was wrong?", wrong: "Wrong paper", blurry: "Blurry or unreadable", missing: "Pages missing", other: "Something else", note: "Tell us more (optional)", send: "Send", thanks: "Thanks — this helps every student.", fix: "Thanks — we'll fix it.", close: "Close" },
  hi: { got: "आपका पेपर डाउनलोड हो रहा है", where: "यह आपके Downloads फ़ोल्डर में मिलेगा।", open: (y: number) => `${y} का पेपर खोलें`, share: "क्लास के साथ शेयर करें", tell: "नए पेपर आने पर मुझे बताएँ", glad: "खुशी हुई कि यह काम आया।", ask: "Rewind मुफ़्त है और इसे रितेश अकेले चलाते हैं। हो सके तो इसे अगले स्टूडेंट के लिए मुफ़्त रखने में मदद करें।", give: `₹${PLANS[0].price} से सपोर्ट करें`, later: "अभी नहीं", q: "क्या यही पेपर चाहिए था?", what: "क्या गड़बड़ थी?", wrong: "गलत पेपर", blurry: "धुंधला / पढ़ा नहीं जाता", missing: "पेज कम हैं", other: "कुछ और", note: "थोड़ा और बताएँ (ज़रूरी नहीं)", send: "भेजें", thanks: "धन्यवाद — इससे सभी स्टूडेंट्स को मदद मिलती है।", fix: "धन्यवाद — हम इसे ठीक करेंगे।", close: "बंद करें" },
};
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

export default function PaperFeedback({ paper, lang, next, share }: { paper: string; lang: Lang; next?: { id: string; year: number }; share: ShareData }) {
  const t = T[lang === "hi" ? "hi" : "en"];
  const [ask, setAsk] = useState(false); const [step, setStep] = useState<"" | "got" | "why" | "support" | "done">(""); const [reasons, setReasons] = useState<string[]>([]); const [note, setNote] = useState(""); const [msg, setMsg] = useState("");
  useEffect(() => {
    let timer = 0;
    const got = () => { clearTimeout(timer); timer = window.setTimeout(() => { setAsk(!get(`rw_fb:${paper}`) && Number(get("rw_fb_off") || 0) < Date.now()); setStep("got"); }, 900); };
    addEventListener("rw:downloaded", got);
    return () => { clearTimeout(timer); removeEventListener("rw:downloaded", got); };
  }, [paper]);
  const send = (score: number, r?: string[], n?: string) => {
    put(`rw_fb:${paper}`, String(score));
    void authHeader().then((h) => fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify({ kind: "paper", paper, score, reason: r, note: n }) })).catch(() => {});
  };
  const close = () => { if (step === "got" && ask) put("rw_fb_off", String(Date.now() + 7 * 86400_000)); setStep(""); };
  useEffect(() => { if (step !== "done") return; const id = setTimeout(() => setStep(""), 2600); return () => clearTimeout(id); }, [step]);
  if (!step) return null;
  const canTell = pushSupported() && !pushOn() && Notification.permission !== "denied"; // the moment they have a reason to want it
  const X = <button type="button" className="fbk-x" aria-label={t.close} onClick={close}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>;
  return (
    <div className="fbk" role="dialog" aria-label={step === "got" ? t.got : t.q}>
      {X}
      {step === "got" && <>
        <div className="fbk-got"><Doodle d="bag" size={88} /><div><h3>{t.got}</h3><p>{t.where}</p></div></div>
        <div className="fbk-row">{next && <Link href={`/paper/${next.id}`} prefetch={false}>{t.open(next.year)}</Link>}<ShareButton data={share} hi={lang === "hi"}>{t.share}</ShareButton></div>
        {canTell && <button type="button" className="fbk-tell" onClick={() => { setStep(""); openNotify(); }}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>{t.tell}</button>}
        {ask && <div className="fbk-right"><span>{t.q}</span>
        <button type="button" aria-label="Yes" onClick={() => { send(1); sfx("ok"); setMsg(t.thanks);
          if (mayAskRating()) { setStep(""); dispatchEvent(new Event("rw:rate")); return; }
          if (!PLUS_ON || plusHere() || Number(get("rw_ask_off") || 0) > Date.now()) return setStep("done");
          put("rw_ask_off", String(Date.now() + 7 * 86400_000)); setStep("support"); track("ask"); }}>👍</button>
        <button type="button" aria-label="No" onClick={() => setStep("why")}>👎</button></div>}</>}
      {step === "why" && <form onSubmit={(e) => { e.preventDefault(); send(-1, reasons.length ? reasons : ["other"], note); sfx("ok"); setMsg(t.fix); setStep("done"); }}>
        <h3>{t.what}</h3>
        <div className="fbk-row chips">{(["wrong", "blurry", "missing", "other"] as const).map((k) => <button key={k} type="button" aria-pressed={reasons.includes(k)} onClick={() => setReasons(toggle(reasons, k))}>{t[k]}</button>)}</div>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} placeholder={t.note} aria-label={t.note} />
        <button className="fbk-send" type="submit">{t.send}</button>
      </form>}
      {step === "support" && <><h3>{t.glad}</h3><p className="fbk-ask">{t.ask}</p>
        <Link className="fbk-send" href="/plus?plan=month" onClick={() => track("askyes")}>{t.give}</Link>
        <button type="button" className="fbk-later" onClick={close}>{t.later}</button></>}
      {step === "done" && <p className="fbk-done" role="status">{msg}</p>}
    </div>
  );
}
