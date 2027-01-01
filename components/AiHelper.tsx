"use client";
// Revi — Rewind's paper buddy. On a paper page it opens that paper's questions; everywhere else it asks for photos or a
// PDF first. Each question gets "Ask Revi": the answer, the working, and one thing to remember. Answers are made once
// by free open models and saved, so most open instantly. Styled like the rest of Rewind: sky tint, soft cards.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { firstPagePreview } from "@/lib/readPaper";
import dynamic from "next/dynamic";
import type { Lang } from "@/lib/i18n";
import { exportKey, optText, ownLabels, qText } from "./revi/exportKey";
import { findQ } from "./revi/findQ";
import ReviMark from "./revi/ReviMark";
import { useSheetDrag } from "./sheetDrag";
import { client } from "@/lib/authClient";
import "./revi/revi.css";
import { buzz, sfx } from "@/lib/sound";
import { tidySpeech } from "@/lib/speech";
import RewardGate from "./RewardGate";
import { adDemo, demoGateOnce } from "@/lib/adDemo";
import { FREE, REWARDS, type Pass } from "@/lib/passRule";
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
    pause: "Stop", cont: "Continue", back: "Answers", recent: "Recent", hideRecent: "Hide recent", showRecent: "Show recent", newP: "New paper", noRecent: "Papers you use Revi on show up here.", del: "Remove", ofN: (a: number, b: number) => `${a} of ${b} answered`, nQs: (n: number) => `Chat · ${n} question${n === 1 ? "" : "s"}`, stopped: "Stopped. Pick up where Revi left off whenever you like.", stopRead: "Stop", goOn: "Continue reading", answered: (a: number, b: number) => `${a} of ${b} answered`, answering: (a: number, b: number) => `Answering… ${a} of ${b}`, allDone: (n: number) => `All ${n} answered`, export: "Export", fmt: { pdf: "PDF document", word: "Word document", text: "Plain text" }, yours: "Your paper", left: (n: number) => `${n} free left today`, unlocked: "Unlocked",
    simple: "Explain simply", more: "Ask about it", mine: "Check my answer", answers: "Answers", chatTab: "Chat", hideAll: "Hide answers", showAll: "Show answers",
    morePh: (n: string) => `Ask anything about Q${n}`, minePh: (n: string) => `Type or say your answer to Q${n}`, drop: "Not about this question",
    saySimple: (n: string) => `Explain Q${n} simply`, next: [["Simpler", "Explain that again in simpler words"], ["An example", "Give me one example"], ["Test me", "Ask me one question to check I understood"]] as [string, string][],
    sampleQ: "State Ohm\u2019s law. A 6 V battery drives 2 A through a wire. Find its resistance.", sampleA: "**Ohm\u2019s law:** at a constant temperature, the current in a conductor is proportional to the voltage across it, so $V = IR$.\n\n$$R = \\frac{V}{I} = \\frac{6}{2}$$\n\n**R = 3 Ω**",
    ask: "Ask Revi", busy: "Working it out…", writing: "Writing…", hide: "Hide answer", again: "Show answer",
    ans: "Answer", how: "How to get there", cut: "The answer stopped early. Tap Ask Revi to try again.", tip: "Remember", copy: "Copy", copied: "Copied", report: "Wrong answer?", reported: "Thanks — flagged for a recheck",
    foot: "Revi can make mistakes. Check important answers with your book or teacher.",
    paperPh: "Ask about this paper, or anything else", findPh: "Ask any study question",
    send: "Send", mic: "Speak your question", micStop: "Stop and write it down", hearing: "Just a moment…", listening: "Listening…",
    micNo: "Allow the microphone to speak your question.", micEmpty: "I didn't catch that. Try again, a little closer.", micLimit: "That's all the voice input for today. You can still type.", micFail: "Voice input didn't work just now. Try again, or type it.", secs: "Go to a section",
    readingPaper: "Reading this paper", readingYours: "Reading your paper",
    scan: "This paper has no file I can read.", none: "I couldn't find any questions here. Clearer photos usually help.", retry: "Try again",
    fig: "has a diagram", close: "Close", marks: (n: number) => `${n} mark${n === 1 ? "" : "s"}`,
    hello: "What are you studying?", helloS: "Ask any question from your subjects. Or tap + to add a question paper, and Revi writes the whole answer key.",
    add: "Add a paper", starts: [["Explain", "Explain "], ["Solve a numerical", "Solve this numerical: "], ["Repeated questions", "/guides"], ["Revision notes", "Make short revision notes on "], ["Practice questions", "Give me 5 practice questions on "], ["Plan my revision", "Plan my revision for "]] as [string, string][], soon: "That's a lot at once. Wait 10 minutes, then ask again.", foundN: (n: number) => `Found ${n} question${n === 1 ? "" : "s"}`, chatLimit: "That's all the questions for today. Come back tomorrow.",
    cam: "Scan with camera", pick: "Upload a paper", tips: ["Photos or PDF", "up to 10 pages"],
    pages: "pages", attReading: "Reading your paper…", attReady: (n: number) => (n ? `Read · ${n} question${n === 1 ? "" : "s"}` : "Couldn\u2019t read the questions — ask anyway, or try clearer photos"), attWait: "Reading your paper — one moment", attDrop: "Remove this paper",
    another: "Try another paper", signT: "Sign in to use Revi", signS: REWARDS ? `Free for ${FREE.revi} new papers a day.` : "Revi is free for every Rewind student. Sign in once and it works on any paper.", signIn: "Sign in", signUp: "Create a free account", tooBig: "That PDF is too big — try photos of the pages instead.",
  },
  hi: {
    fabPaper: "इस पेपर के बारे में Revi से पूछें", fabAny: "Revi से पूछें — किसी भी पेपर की उत्तर कुंजी", who: "किसी भी पेपर की उत्तर कुंजी",
    nudge: "किसी प्रश्न पर अटके हैं? मुझसे पूछें।", nudgeX: "हटाएँ",
    pause: "रोकें", cont: "जारी रखें", back: "उत्तर", recent: "हाल के", hideRecent: "हाल के छिपाएँ", showRecent: "हाल के दिखाएँ", newP: "नया पेपर", noRecent: "जिन पेपरों पर आप Revi चलाएँगे, वे यहाँ दिखेंगे।", del: "हटाएँ", ofN: (a: number, b: number) => `${b} में से ${a} हल`, nQs: (n: number) => `चैट · ${n} सवाल`, stopped: "रोक दिया। जब चाहें, वहीं से आगे बढ़ें।", stopRead: "रोकें", goOn: "पढ़ना जारी रखें", answered: (a: number, b: number) => `${b} में से ${a} हल`, answering: (a: number, b: number) => `हल कर रहे हैं… ${b} में से ${a}`, allDone: (n: number) => `सभी ${n} हल`, export: "एक्सपोर्ट", fmt: { pdf: "PDF फ़ाइल", word: "Word फ़ाइल", text: "सादा टेक्स्ट" }, yours: "आपका पेपर", left: (n: number) => `आज ${n} फ़्री बाकी`, unlocked: "अनलॉक",
    simple: "आसान भाषा में", more: "इसके बारे में पूछें", mine: "मेरा उत्तर जाँचें", answers: "उत्तर", chatTab: "चैट", hideAll: "उत्तर छिपाएँ", showAll: "उत्तर दिखाएँ",
    morePh: (n: string) => `Q${n} के बारे में कुछ भी पूछें`, minePh: (n: string) => `Q${n} का अपना उत्तर लिखें या बोलें`, drop: "इस सवाल के बारे में नहीं",
    saySimple: (n: string) => `Q${n} आसान भाषा में समझाएँ`, next: [["और आसान", "इसे और आसान शब्दों में समझाएँ"], ["एक उदाहरण", "एक उदाहरण दें"], ["मुझे परखें", "मुझसे एक सवाल पूछें ताकि पता चले मैं समझा या नहीं"]] as [string, string][],
    sampleQ: "ओम का नियम लिखिए। 6 V की बैटरी एक तार में 2 A धारा भेजती है। तार का प्रतिरोध ज्ञात कीजिए।", sampleA: "**ओम का नियम:** ताप स्थिर रहे तो चालक में धारा उसके सिरों के वोल्टेज के समानुपाती होती है, यानी $V = IR$.\n\n$$R = \\frac{V}{I} = \\frac{6}{2}$$\n\n**R = 3 Ω**",
    ask: "Revi से पूछें", busy: "सोच रहा है…", writing: "लिख रहा है…", hide: "उत्तर छिपाएँ", again: "उत्तर देखें",
    ans: "उत्तर", how: "कैसे हल करें", cut: "उत्तर बीच में रुक गया। फिर से Revi से पूछें।", tip: "याद रखें", copy: "कॉपी", copied: "कॉपी हुआ", report: "उत्तर गलत है?", reported: "धन्यवाद — दोबारा जाँचेंगे",
    foot: "Revi से गलती हो सकती है। ज़रूरी उत्तर किताब या टीचर से मिलाएँ।",
    paperPh: "इस पेपर के बारे में पूछें, या कुछ और", findPh: "पढ़ाई का कोई भी सवाल पूछें",
    send: "भेजें", mic: "बोलकर पूछें", micStop: "रोकें और लिखें", hearing: "एक पल…", listening: "सुन रहे हैं…",
    micNo: "बोलकर पूछने के लिए माइक की अनुमति दें।", micEmpty: "सुनाई नहीं दिया। थोड़ा पास से फिर कोशिश करें।", micLimit: "आज के लिए बोलकर पूछना पूरा हुआ। आप लिखकर पूछ सकते हैं।", micFail: "अभी बोलकर पूछना नहीं चला। फिर कोशिश करें या लिखें।", secs: "किसी सेक्शन पर जाएँ",
    readingPaper: "यह पेपर पढ़ रहे हैं", readingYours: "आपका पेपर पढ़ रहे हैं",
    scan: "इस पेपर में पढ़ने लायक फ़ाइल नहीं है।", none: "मुझे यहाँ कोई प्रश्न नहीं मिला। साफ़ फ़ोटो से मदद मिलती है।", retry: "फिर कोशिश करें",
    fig: "चित्र वाला", close: "बंद करें", marks: (n: number) => `${n} अंक`,
    hello: "आज क्या पढ़ रहे हैं?", helloS: "अपने विषयों से कोई भी सवाल पूछें। या + दबाकर प्रश्न पत्र जोड़ें, Revi पूरी उत्तर कुंजी लिखेगा।",
    add: "पेपर जोड़ें", starts: [["समझाएँ", "समझाएँ: "], ["न्यूमेरिकल हल करें", "यह न्यूमेरिकल हल करें: "], ["बार-बार आने वाले सवाल", "/guides"], ["रिवीज़न नोट्स", "छोटे रिवीज़न नोट्स बनाएँ: "], ["प्रैक्टिस सवाल", "5 प्रैक्टिस सवाल दें: "], ["रिवीज़न प्लान", "रिवीज़न प्लान बनाएँ: "]] as [string, string][], soon: "एक साथ बहुत सारे सवाल हो गए। 10 मिनट रुककर फिर पूछें।", foundN: (n: number) => `${n} सवाल मिले`, chatLimit: "आज के सवाल पूरे हुए। कल फिर आएँ।",
    cam: "कैमरे से स्कैन करें", pick: "पेपर अपलोड करें", tips: ["फ़ोटो या PDF", "10 पेज तक"],
    pages: "पेज", attReading: "आपका पेपर पढ़ रहे हैं…", attReady: (n: number) => (n ? `पढ़ लिया · ${n} सवाल` : "सवाल पढ़ नहीं पाए — फिर भी पूछें, या साफ़ फ़ोटो डालें"), attWait: "पेपर पढ़ा जा रहा है — एक पल", attDrop: "यह पेपर हटाएँ",
    another: "दूसरा पेपर", signT: "Revi इस्तेमाल करने के लिए साइन इन करें", signS: REWARDS ? `रोज़ ${FREE.revi} नए पेपर मुफ़्त।` : "Revi हर Rewind स्टूडेंट के लिए मुफ़्त है। एक बार साइन इन करें, हर पेपर पर काम करता है।", signIn: "साइन इन", signUp: "मुफ़्त अकाउंट बनाएँ", tooBig: "PDF बहुत बड़ी है — पेजों की फ़ोटो डालें।",
  },
};

const Mic = <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>;
const Send = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>;
const X = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
// the sidebar button: a panel with its left column (filled when the list is open)
const Panel = (on: boolean) => <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><path d="M9.5 4.5v15" />{on && <path d="M6.5 8h.01M6.5 11h.01" strokeWidth="2.4" strokeLinecap="round" />}</svg>;
const Clock = <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>;
const Back = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>;
const Plus = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
const Stop = <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" /></svg>;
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
// While Revi reads a paper: one short word at a time, the things a student does with a paper. Drawn from the whole
// list in a fresh random order each round (never the same word twice in a row), so it never feels like a fixed loop.
const MUSE = {
  en: ["Rewinding", "Skimming", "Highlighting", "Underlining", "Cramming", "Revising", "Decoding", "Cross-checking", "Mugging up",
    "Scribbling", "Doodling", "Bookmarking", "Dog-earing", "Crunching", "Tallying marks", "Untangling", "Recalling", "Rough-working",
    "Diagramming", "Formula-juggling", "Examiner-guessing", "Syllabus-scanning", "Margin-noting", "Pencil-sharpening", "Chai-sipping",
    "Pondering", "Connecting dots", "Swotting", "Spotting repeats", "Fast-forwarding"],
  hi: ["रिवाइंड", "पन्ने पलटना", "रट्टा मारना", "हाइलाइट", "रिवीज़न", "हिसाब-किताब", "रफ़ वर्क", "सवाल सुलझाना", "चाय की चुस्की",
    "फ़ॉर्मूले याद", "अंक गिनना", "लिखावट पढ़ना", "कड़ियाँ जोड़ना", "दोहराना", "सिलेबस देखना", "परीक्षक जैसा सोचना"],
};
function Musing({ hi }: { hi: boolean }) {
  const all = MUSE[hi ? "hi" : "en"];
  const bag = useRef<string[]>([]); const [word, setWord] = useState("");
  const next = useCallback(() => setWord((prev) => {
    if (!bag.current.length) { bag.current = [...all].sort(() => Math.random() - .5); if (bag.current[0] === prev) bag.current.push(bag.current.shift()!); }
    return bag.current.shift()!;
  }), [all]);
  useEffect(() => { next(); const id = setInterval(next, 1800); return () => clearInterval(id); }, [next]);
  return <span className="rv-muse" aria-live="polite"><span key={word}>{word}…</span></span>;
}

/** A reply that is plain JSON, or a paper being read: {"found": n} lines while it reads and the result on the last. */
async function reply(r: Response, found: (n: number) => void) {
  if (!(r.headers.get("content-type") || "").includes("ndjson")) return r.json();
  const rd = r.body!.getReader(); const dec = new TextDecoder(); let buf = "", last: Record<string, unknown> | null = null;
  for (;;) {
    const { value, done } = await rd.read(); buf += done ? "\n" : dec.decode(value, { stream: true });
    let i: number; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue; const j = JSON.parse(l); if (typeof j.found === "number") found(j.found); else last = j; }
    if (done) break;
  }
  if (!last) throw new Error("cut off"); return last as any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

type H = { id: string; kind: "paper" | "upload" | "chat"; title: string; total: number; answered: number; updated_at: string };
// Recent, fetched once per visit: the panel opens with it already there, and changing page doesn't ask again.
let histCache: H[] | null = null;
let histOnce: Promise<H[]> | null = null;

export default function AiHelper({ paperId: pagePaper, lang }: { paperId?: string; lang: Lang; label?: string }) {
  // a paper opened from Recent stays inside Revi (like a chat list): it is answered here, the page behind doesn't change
  const [pick, setPick] = useState<{ kind: "paper" | "upload"; id: string; title: string } | null>(null);
  const paperId = pick ? (pick.kind === "paper" ? pick.id : undefined) : pagePaper;
  const t = T[lang]; const [open, setOpen] = useState(false); const [ready, setReady] = useState(false);
  // the paper page's own "Ask Revi about this paper" button (components/AskRevi.tsx) opens the panel
  useEffect(() => { const o = () => setOpen(true); addEventListener("revi:open", o); return () => removeEventListener("revi:open", o); }, []);
  const [locked, setLocked] = useState<Pass | null>(null); const [pass, setPass] = useState<Pass | null>(null); // today's free papers (REWARDS on)
  const [qs, setQs] = useState<Q[] | null>(null); const [state, setState] = useState<"idle" | "loading" | "scan" | "error" | "stopped">("idle"); const [err, setErr] = useState("");
  // A paper attached inside the chat (the + button): it shows as a chip in the thread, is read while the student
  // waits, and then rides along as context — the conversation never leaves the chat. "reading" holds the composer.
  const [att, setAtt] = useState<{ name: string; st: "reading" | "ready" | "err"; n?: number; err?: string; docked?: boolean; thumb?: string | null; pdf?: boolean } | null>(null);
  const attRef = useRef<typeof att>(null); attRef.current = att;
  // The box is never locked while a paper is being read. A question asked in the meantime is shown at once and waits
  // here for the reading to finish, which is what makes attaching feel instant instead of broken.
  const gate = useRef<{ p: Promise<void>; go: () => void } | null>(null);
  const openGate = () => { gate.current?.go(); gate.current = null; };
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
    const sb = client;
    sb.auth.getSession().then(({ data }) => setMe(!!data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, ses) => setMe(!!ses)); return () => sub.subscription.unsubscribe();
  }, []);
  // everything Revi has in flight (reading the paper, answers being written) shares one controller: Stop aborts it all
  const ctl = useRef<AbortController>(new AbortController());
  const api = useCallback(async (url: string, init: RequestInit = {}) => {
    const tok = (await client.auth.getSession())?.data.session?.access_token;
    return fetch(url, { ...init, signal: init.signal || ctl.current.signal, headers: { ...(init.headers || {}), ...(tok ? { authorization: `Bearer ${tok}` } : {}) } });
  }, []);

  // a one-time hello next to the button on paper pages (once per browser)
  useEffect(() => {
    if (!pagePaper) return; let seen = "1"; try { seen = localStorage.getItem("rv-hello") || ""; } catch { /* private mode */ }
    if (seen) return; const id = setTimeout(() => setNudge(true), 3500); return () => clearTimeout(id);
  }, [pagePaper]);
  const quiet = () => { setNudge(false); try { localStorage.setItem("rv-hello", "1"); } catch { /* ignore */ } };

  // saved answers that came with the questions, shown at once (open, as if just answered)
  const kept = (a: Record<string, A>) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, { a: v, open: true }])) as Record<string, St>;
  // a paper being read for the first time answers {pending, done, total}: each ask reads a little more
  const [prog, setProg] = useState<{ done: number; total: number } | null>(null);
  const poll = useCallback(async (url: string) => {
    for (let i = 0; i < 80; i++) {
      if (ctl.current.signal.aborted) return;
      const r = await api(url); const j = await reply(r, (n) => setProg({ done: n, total: 0 }));
      if (r.status === 401) { setMe(false); setAtt(null); setState("idle"); return; }
      // reading a big paper finishes here, so a failure has to reach the chip the student is looking at
      if (!r.ok || j.error) { setAtt((a) => (a ? { ...a, st: "err", err: j.error || t.retry } : a)); if (!attRef.current) { setErr(j.error || ""); setState("error"); } return; }
      if (j.scan) { setState("scan"); return; }
      if (j.locked) { setLocked(j.locked); setState("idle"); return; } // today's free papers are used: the choice shows
      if (j.pass) setPass(j.pass);
      if (!j.pending) { setProg(null); setQs(j.questions || []); if (j.answers) setSt((s) => ({ ...s, ...kept(j.answers) })); setState("idle"); return; }
      setProg({ done: j.done || 0, total: j.total || 0 }); await new Promise((res) => setTimeout(res, 700));
    }
    if (!ctl.current.signal.aborted) setState("error");
  }, [api]);
  const load = useCallback(async () => {
    // ad demo mode: the first paper opened in Revi shows the "free papers used" choice, so the ad step can be tried
    if (paperId && adDemo() && demoGateOnce(`revi:${paperId}`)) { setLocked({ ok: false, n: 2, of: 2 }); setState("idle"); return; }
    setState("loading"); setErr(""); setProg(null);
    try { await poll(`/api/ai?paper=${paperId}`); } catch { if (!ctl.current.signal.aborted) setState("error"); }
  }, [paperId, poll]);
  useEffect(() => { if (me && paperId && open && qs === null && state === "idle" && !locked) load(); }, [me, paperId, open, qs, state, load, locked]);
  const upload = async (list: FileList | null) => {
    const fs = Array.from(list || []).slice(0, 10); if (!fs.length) return;
    const pdf = fs.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (pdf && pdf.size > 4_200_000) { setAtt({ name: pdf.name, st: "err", err: t.tooBig }); return; }
    const name = pdf ? pdf.name : fs.length === 1 ? fs[0].name : `${fs.length} ${t.pages}`;
    setAtt({ name, st: "reading", pdf: !!pdf }); setErr(""); setProg(null);
    let go!: () => void; gate.current = { p: new Promise<void>((r) => { go = r; }), go };
    void firstPagePreview(pdf || fs[0]).then((thumb) => setAtt((a) => (a && a.st !== "err" ? { ...a, thumb } : a)));
    try {
      const fd = new FormData();
      if (pdf) fd.append("file", pdf, pdf.name); else for (const [i, f] of fs.entries()) fd.append("file", await shrink(f), `page-${i + 1}.jpg`);
      const r = await api("/api/ai/upload", { method: "POST", body: fd }); const j = await reply(r, (n) => setProg({ done: n, total: 0 }));
      if (r.status === 401) { setMe(false); setState("idle"); return; }
      if (!r.ok || j.error) { setAtt((a) => ({ name, st: "err", err: j.error || t.retry, thumb: a?.thumb, pdf: a?.pdf })); return; }
      setUp(j.id); setSt({}); setUpName(pdf ? pdf.name.replace(/\.pdf$/i, "") : `${t.yours} · ${new Date().toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short" })}`);
      if (j.pending) { setProg({ done: j.done || 0, total: j.total || 0 }); await poll(`/api/ai?upload=${j.id}`); return; }
      setQs(j.questions || []); setAtt({ name, st: "ready", n: (j.questions || []).length }); setState("idle");
    } catch { if (!ctl.current.signal.aborted) setAtt((a) => ({ name, st: "err", err: t.retry, thumb: a?.thumb, pdf: a?.pdf })); }
    finally { openGate(); } // whatever happened, a waiting question must stop waiting
  };
  const reset = () => { setChat([]); setView("key"); setFocus(null); chatId.current = ""; setLocked(null); setPass(null); setPick(null); setQs(null); setUp(""); setSt({}); setState("idle"); setErr(""); setAtt(null); started.current = ""; };
  // a big PDF finishes through poll(), not the first response: the chip turns from "Reading" to its question count here
  useEffect(() => { if (att?.st === "reading" && qs) { setAtt((a) => (a ? { ...a, st: "ready", n: qs.length } : a)); openGate(); } }, [qs]); // eslint-disable-line react-hooks/exhaustive-deps
  const target = paperId ? { paper: paperId } : { upload: up };

  // Closing ends the conversation, the way ChatGPT and Claude do: it is already saved under Recent, so reopening
  // starts a fresh one instead of dropping the student back into an old chat. A paper's own helper keeps its state
  // (it belongs to the page), and a reply still being written is left alone.
  useEffect(() => {
    if (open || paperId || state === "loading" || !chatId.current) return;
    reset();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // the page behind stays still while the sheet is open; Esc closes (with the same shrink as the close button)
  const closeRef = useRef(() => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const de = document.documentElement; const prev = de.style.overflow; de.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); }; addEventListener("keydown", k);
    return () => { de.style.overflow = prev; removeEventListener("keydown", k); };
  }, [open]);

  // phones: the sheet is pulled down to close, from its top or from the content scrolled to the top (sheetDrag)
  const sheetRef = useRef<HTMLElement>(null); const mainRef = useRef<HTMLDivElement>(null);
  // the message box under the answers: on a paper it finds a question ("Q12", a few words) and answers it if it isn't
  // yet; before any paper it's Revi's study chat (below). The mic sends a spoken question as soon as app/api/ai/hear writes it.
  const [msg, setMsg] = useState("");
  const { handle, close: sheetClose } = useSheetDrag(sheetRef, mainRef, () => setOpen(false), open);
  // Computers and tablets: Revi settles in over the page, a quick fade with a slight zoom that leans from its button,
  // and its parts follow a beat later (side list, then the answers). Closing is the same, shorter and the other way.
  const fabRef = useRef<HTMLButtonElement>(null); const shutting = useRef(false);
  const big = () => typeof window !== "undefined" && window.matchMedia("(min-width: 641px)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lean = (el: HTMLElement) => { const f = fabRef.current?.getBoundingClientRect(); el.style.transformOrigin = f?.width ? `${f.left + f.width / 2}px ${f.top + f.height / 2}px` : "50% 100%"; };
  useLayoutEffect(() => {
    if (!open || !big()) return; const el = sheetRef.current; if (!el) return; lean(el);
    el.animate([{ opacity: 0, transform: "scale(.965)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
    el.querySelectorAll<HTMLElement>(":scope > .rv-side, .rv-col > .rv-main:not([hidden]), .rv-col > .rv-bar").forEach((c, i) =>
      c.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 360, delay: 70 + i * 50, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" }));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => {
    const el = sheetRef.current; if (!el || !big()) { sheetClose(); return; } if (shutting.current) return; shutting.current = true; lean(el);
    const a = el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.975)" }], { duration: 170, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" });
    const done = () => { shutting.current = false; setOpen(false); }; a.onfinish = done; setTimeout(() => shutting.current && done(), 400);
  };
  const patch = (k: string, v: St) => setSt((s) => ({ ...s, [k]: { ...s[k], ...v } }));
  // A saved answer comes back whole (JSON). A new one streams in as plain text while the AI writes it, and is shown as
  // it arrives (redrawn at most every 50 ms).
  const solve = async (q: Q): Promise<"go" | "stop"> => { // "stop": signed out or over today's limit, so the rest wait
    patch(q.key, { busy: true, err: "", open: true });
    try {
      const r = await api("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...target, key: q.key }) });
      if (r.status === 401) { setMe(false); patch(q.key, { busy: false }); return "stop"; }
      if (r.status === 402) { patch(q.key, { busy: false }); setLocked((x) => x || { ok: false, n: FREE.revi, of: FREE.revi }); setQs(null); return "stop"; }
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
    } catch { if (ctl.current.signal.aborted) return "stop"; patch(q.key, { busy: false, live: false, err: t.retry }); return "go"; }
  };
  // answers still being written are dropped (a half answer isn't kept); finished ones stay
  const settle = (s: Record<string, St>) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.busy || v.live ? { ...v, busy: false, live: false, a: v.live ? undefined : v.a } : v]));
  // Stop: everything at once — the reading of the paper and every answer being written. What was finished stays.
  const halt = () => {
    stop.current = true; ctl.current.abort(); ctl.current = new AbortController(); setRunning(false); setProg(null);
    setSt(settle);
    if (state === "loading") setState("stopped");
  };
  const goOn = () => { if (paperId) void load(); else if (up) { setState("loading"); void poll(`/api/ai?upload=${up}`).catch(() => setState("error")); } else reset(); };
  // The whole paper is answered as soon as Revi opens, like an answer key: three questions at a time, top to bottom
  // (saved answers arrive at once; new ones are written live).
  const all = async () => {
    if (!qs) return; stop.current = false; setRunning(true); const t0 = Date.now();
    const todo = qs.filter((q) => !st[q.key]?.a || st[q.key]?.err); let next = 0;
    const lane = async () => { while (!stop.current && next < todo.length) { if ((await solve(todo[next++])) === "stop") stop.current = true; } };
    await Promise.all([lane(), lane(), lane()]);
    setRunning(false); if (!stop.current && Date.now() - t0 > 2000) sfx("reply"); // the key is ready: once, and only if they waited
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
  // Recent (like the chat list in other AI apps): papers this student used Revi on, saved to their account.
  // Reopening one is instant: its questions and answers are already saved per paper.
  const [hist, setHistRaw] = useState<H[] | null>(histCache); const [showHist, setShowHist] = useState(false); const [upName, setUpName] = useState("");
  // every change to Recent is kept for the rest of the visit too, so a new chat is still listed after a page change
  const setHist = useCallback((v: H[] | ((p: H[] | null) => H[])) => setHistRaw((p) => (histCache = typeof v === "function" ? v(p) : v)), []);
  // computers: the Recent list folds into a slim rail (like the chat list in ChatGPT or Claude), remembered on this device
  const [side, setSide] = useState(true);
  useEffect(() => { try { setSide(localStorage.getItem("rv-side") !== "0"); } catch { /* storage off: open */ } }, []);
  // the list's width (computers): drag its edge to widen it, up to half of Revi, so long paper names show in full;
  // remembered on this device. A click (no drag) folds or opens it; a double-click puts the width back.
  const SIDE_W = 272; const [sideW, setSideW] = useState(SIDE_W); const [resizing, setResizing] = useState(false);
  useEffect(() => { try { const w = Number(localStorage.getItem("rv-side-w")); if (w >= 220) setSideW(w); } catch { /* default width */ } }, []);
  const edge = useRef<{ x: number; w: number; moved: boolean } | null>(null);
  const keepW = (w: number) => { setSideW(w); try { localStorage.setItem("rv-side-w", String(Math.round(w))); } catch { /* fine */ } };
  const edgeMove = (x: number) => {
    const d = edge.current; if (!d) return; const dx = x - d.x; if (!d.moved && Math.abs(dx) < 4) return;
    if (!d.moved) { d.moved = true; setResizing(true); }
    if (side) setSideW(Math.min(Math.max(220, d.w + dx), Math.max(220, (sheetRef.current?.clientWidth || 900) / 2)));
  };
  const edgeUp = (x: number) => {
    const d = edge.current; edge.current = null; setResizing(false); if (!d) return; const dx = x - d.x;
    if (!d.moved) { flipSide(); return; }                               // a click
    if (!side) { if (dx > 24) flipSide(); return; }                      // folded: drag right to open
    if (d.w + dx < 160) { setSideW(d.w); flipSide(); return; }           // dragged nearly shut: fold it
    keepW(Math.min(Math.max(220, d.w + dx), Math.max(220, (sheetRef.current?.clientWidth || 900) / 2)));
  };
  const flipSide = useCallback(() => setSide((x) => { try { localStorage.setItem("rv-side", x ? "0" : "1"); } catch { /* fine */ } return !x; }), []);
  useEffect(() => { // Ctrl/⌘ + . folds it from the keyboard
    if (!open || !me) return; const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === ".") { e.preventDefault(); flipSide(); } };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [open, me, flipSide]);
  // Recent used to be fetched when the panel opened, so it arrived a moment after the panel did. It is fetched once
  // the page is idle instead, and kept for the rest of the visit, so it is already there when the panel opens.
  useEffect(() => {
    if (!me) return;
    if (histCache) { setHist(histCache); if (!open) return; }
    let live = true;
    const go = () => { (histOnce ||= api("/api/revi/history").then((r) => r.json()).then((j: { items?: H[] }) => (histCache = j.items || [])).catch(() => (histCache = [])))
      .then((x) => { if (live) setHist(x); }); };
    // when it is already open the student is waiting, so don't sit in the idle queue
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (h: number) => void };
    if (open || !w.requestIdleCallback) { go(); return () => { live = false; }; }
    const h = w.requestIdleCallback(go, { timeout: 4000 });
    return () => { live = false; w.cancelIdleCallback?.(h); };
  }, [open, me, api]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = paperId || up;
  // the live name of an uploaded paper, so a question asked while it was still being read does not go out with the
  // name as it was when the question was typed. A ref, not a call at render time: curTitle reads document.title,
  // which does not exist on the server.
  const upNameRef = useRef(""); upNameRef.current = upName;
  const curTitle = () => pick ? pick.title : paperId && typeof document !== "undefined" ? document.title.replace(/\s*\|\s*Rewind$/, "").replace(/\s+Question Paper PDF$/i, "").trim() : upNameRef.current || t.yours;
  useEffect(() => { // saved when the list is ready and again whenever answering pauses (finished, stopped)
    if (!me || !cur || !qs?.length || running) return;
    const item = { kind: paperId ? "paper" as const : "upload" as const, id: cur, title: curTitle(), total: qs.length, answered: done };
    const id = setTimeout(() => {
      fetch("/api/revi/history", { method: "POST", headers: { "content-type": "application/json", ...(tokRef.current ? { authorization: `Bearer ${tokRef.current}` } : {}) }, body: JSON.stringify(item) }).catch(() => {});
      setHist((h) => [{ ...item, updated_at: new Date().toISOString() }, ...(h || []).filter((x) => x.id !== item.id)]);
    }, 1200);
    return () => clearTimeout(id);
  }, [me, cur, qs, running, done]); // eslint-disable-line react-hooks/exhaustive-deps
  const tokRef = useRef(""); useEffect(() => { client.auth.getSession().then(({ data }) => { tokRef.current = data.session?.access_token || ""; }); }, [open, me]);
  // What was open stays in memory, so going back to it is instant; a Recent item the pointer rests on is fetched ahead.
  const memo = useRef(new Map<string, { qs: Q[]; st: Record<string, St> }>()); const warming = useRef(new Set<string>());
  const warm = (h: H) => {
    if (h.id === cur || memo.current.has(h.id) || warming.current.has(h.id)) return; warming.current.add(h.id);
    api(`/api/ai?${h.kind === "paper" ? `paper=${h.id}&peek=1` : `upload=${h.id}`}`).then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j?.questions && !j.pending) memo.current.set(h.id, { qs: j.questions, st: kept(j.answers || {}) }); else warming.current.delete(h.id); })
      .catch(() => warming.current.delete(h.id));
  };
  const openItem = (h: H) => {
    setShowHist(false);
    if (h.kind === "chat") { // a saved conversation: no paper, just put the questions and answers back
      const load = () => api(`/api/revi/chat?id=${h.id}`).then((r) => (r.ok ? r.json() : null))
        .then((j: { turns?: { q: string; a: string }[] } | null) => setChat(j?.turns || [])).catch(() => {});
      setFocus(null); chatId.current = h.id; setChat([]); setView("chat");
      if (cur && cur === pagePaper) { void load(); return; } // on a paper's own page the paper stays open beside the chat
      if (cur && qs) memo.current.set(cur, { qs, st: settle(st) });
      halt(); started.current = ""; setErr(""); setProg(null); setLocked(null); setPass(null);
      setPick(null); setUp(""); setUpName(""); setQs(null); setSt({}); setState("idle");
      void load(); return;
    }
    setView("key"); if (h.id === cur) return;
    if (cur && qs) memo.current.set(cur, { qs, st: settle(st) });
    halt(); started.current = ""; setErr(""); setProg(null); setLocked(null); setPass(null);
    chatId.current = ""; setChat([]); setFocus(null); // leaving the chat behind: the next question starts a new one
    setPick(h.id === pagePaper ? null : { kind: h.kind, id: h.id, title: h.title });
    setUp(h.kind === "upload" ? h.id : ""); setUpName(h.kind === "upload" ? h.title : "");
    const m = memo.current.get(h.id);
    if (m) { setQs(m.qs); setSt(m.st); setState("idle"); return; }
    setQs(null); setSt({});
    if (h.kind === "paper") setState("idle"); // the paper loads on its own (below), its saved answers with it
    else { setState("loading"); void poll(`/api/ai?upload=${h.id}`).catch(() => setState("error")); }
  };
  const dropItem = (h: H) => { setHist((x) => (x || []).filter((y) => y.id !== h.id)); api(`/api/revi/history?id=${h.id}`, { method: "DELETE" }).catch(() => {}); };
  // opened from Recent on another page: /paper/…?revi=1 opens Revi; /?revi_up=… opens that upload
  useEffect(() => {
    const u = new URL(location.href); const r = u.searchParams.get("revi"), ru = u.searchParams.get("revi_up"); if (!r && !ru) return;
    u.searchParams.delete("revi"); u.searchParams.delete("revi_up"); history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    setOpen(true); if (ru && !paperId && /^[0-9a-f-]{36}$/i.test(ru)) { setUp(ru); setState("loading"); void poll(`/api/ai?upload=${ru}`).catch(() => setState("error")); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ago = (iso: string) => { const d = (Date.parse(iso) - Date.now()) / 1000; const f = new Intl.RelativeTimeFormat(lang === "hi" ? "hi" : "en", { numeric: "auto" });
    for (const [u, n] of [["day", 86400], ["hour", 3600], ["minute", 60]] as const) if (Math.abs(d) >= n) return f.format(Math.round(d / n), u); return f.format(0, "minute"); };
  const recent = (hist || []).length ? <ul className="rv-hist">{(hist || []).map((h) => <li key={h.id} className={h.id === cur ? "on" : ""}>
      <button type="button" className="rv-hist-go" onPointerEnter={() => warm(h)} onFocus={() => warm(h)} onClick={() => openItem(h)}><b>{h.title}</b><small>{h.kind === "chat" ? t.nQs(h.total) : t.ofN(h.answered, h.total)} · {ago(h.updated_at)}</small></button>
      <button type="button" className="rv-hist-x" aria-label={`${t.del}: ${h.title}`} onClick={() => dropItem(h)}>{X}</button></li>)}</ul>
    : <p className="rv-hist-none">{t.noRecent}</p>;
  // the whole answer key, for export: this paper's name (or "Your paper"), each question with its answer as shown
  const [exp, setExp] = useState(false);
  useEffect(() => {
    if (!exp) return; const off = (e: PointerEvent) => { if (!(e.target as Element).closest?.(".rv-exp")) setExp(false); };
    document.addEventListener("pointerdown", off); return () => document.removeEventListener("pointerdown", off);
  }, [exp]);
  const keyOf = () => ({ hi: lang === "hi", title: curTitle(),
    qs: (qs || []).map((q) => { const a = st[q.key]?.a || {}; return { n: q.n, text: q.text, marks: q.marks, options: q.options, section: q.section,
      md: a.md ?? `${a.answer || ""}${a.steps?.length ? `\n\n${a.steps.map((x, i) => `${i + 1}. ${x}`).join("\n")}` : ""}${a.tip ? `\n\n> ${a.tip}` : ""}` }; }) });
  closeRef.current = close;
  const secs = [...new Set((qs || []).map((q) => q.section).filter((x): x is string => !!x))].slice(0, 8);
  const short = (x: string) => { const s = x.split(/\s*[/(:]/)[0].trim() || x; return secs.filter((y) => y.startsWith(s)).length > 1 ? x : s; };
  const go = (q: Q, answer = true) => {
    const el = mainRef.current?.querySelector(`[data-key="${CSS.escape(q.key)}"]`) as HTMLElement | null; if (!el) return;
    el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (!answer) return;
    el.animate([{ backgroundColor: "color-mix(in srgb, var(--sun, #FFD43B) 30%, transparent)" }, { backgroundColor: "transparent" }], { duration: 1600, easing: "ease-out" });
    const s = st[q.key]; if (!s?.a && !s?.busy && !s?.live) void solve(q);
  };
  // Revi's chat (no paper open): any study question, streamed from app/api/ai/chat; off-topic gets a polite "studies only"
  type C = { q: string; a: string; live?: boolean; err?: string; file?: string; thumb?: string; copied?: boolean; tag?: string }; // err: shown under the answer (cut short, failed); file: the paper attached when this was asked
  const [chat, setChat] = useState<C[]>([]); const chatLive = !!chat.at(-1)?.live;
  // Chats are saved like papers are: the id is made when the first question is asked, so an unused Revi saves nothing.
  const lastQ = useRef<Q | undefined>(undefined); const chatId = useRef(""); const chatCtl = useRef(new AbortController());
  // a paper's answers and the chat about it, one at a time in the same place
  const [view, setView] = useState<"key" | "chat">("key");
  // the question the next message is about ("Ask about it"), or the one the student is answering ("Check my answer")
  const [focus, setFocus] = useState<{ q: Q; mode: "ask" | "mine" } | null>(null);
  // answers hidden, to try each question first; the ones opened since
  const [hidden, setHidden] = useState(false); const [peek, setPeek] = useState<Record<string, boolean>>({});
  useEffect(() => { try { setHidden(localStorage.getItem("rv-hide") === "1"); } catch { /* storage off: shown */ } }, []);
  // the chat is showing: on its own before any paper (or with one attached), or as the other side of a paper's answers
  const talk = !!chat.length && (view === "chat" || (!paperId && state === "idle" && (qs === null || !!att)));
  const flipHidden = () => { setPeek({}); setHidden((x) => { try { localStorage.setItem("rv-hide", x ? "0" : "1"); } catch { /* fine */ } return !x; }); };
  const last = (v: Partial<C>) => setChat((c) => c.map((x, i) => (i === c.length - 1 ? { ...x, ...v } : x)));
  // With a paper open the chat is about that paper, so its questions go along as context: "explain question 12" then
  // means the paper's question 12. Trimmed, because this rides on every message.
  const qsRef = useRef<typeof qs>(null); qsRef.current = qs;
  // The question it's about goes whole, with the answer Revi gave; the others only as a line each.
  const paperCtx = (about?: Q, before?: Q) => {
    const list = qsRef.current;
    // read, but nothing came out of it (a scan the reader could not parse): Revi is still told there is a paper, so
    // it says it could not read this one instead of asking the student to type their questions out
    if (!list?.length) return attRef.current && attRef.current.st !== "err"
      ? `The student has attached "${attRef.current.name}". Its questions could not be read, so you cannot see them. Say so plainly and suggest clearer photos or a text PDF. Do not ask them to type the questions out.`
      : undefined;
    const on = about || before; const a = on && st[on.key]?.a; const num = (x: Q) => x.n.replace(/^Q\.?\s*/i, "");
    const whole = on ? `${about ? "The student is asking about" : "The chat was last about"} question ${num(on)}${on.marks ? ` (${on.marks} marks)` : ""}:\n${on.text.slice(0, 1500)}${on.options?.length ? `\n${on.options.join(" | ").slice(0, 400)}` : ""}${a ? `\nThe answer key says: ${(a.md ?? a.answer ?? "").slice(0, 1100)}` : ""}\n\nThe whole paper:\n` : "";
    let left = 4200 - whole.length;
    const lines = list.map((x) => `${x.n}. ${x.text.replace(/\s+/g, " ").slice(0, 140)}`).filter((l) => (left -= l.length + 1) > 0);
    return `${curTitle()}\n${whole}${lines.join("\n")}`; // only ever called from the browser, so document.title is there
  };
  // about: the question it's about; say: what is sent, when that is more than what the student sees in the chat
  const ask = async (q: string, file?: string, about?: Q, say = q) => {
    if (qsRef.current?.length) setView("chat");
    // the question named in the message ("Q3"); one that names none may be following up on the last one
    const now = about || (/\bq(?:uestion)?\.?\s*\d/i.test(q) && qsRef.current ? findQ(qsRef.current, q) : undefined); const before = chat.length ? lastQ.current : undefined; lastQ.current = now || before;
    const sig = (chatCtl.current = new AbortController()).signal; let md = "";
    const history = chat.filter((c) => c.a && !c.err).slice(-4).map(({ q, a }) => ({ q, a }));
    setChat((c) => [...c, { q, a: "", live: true, file, thumb: attRef.current?.thumb || undefined, tag: about && !q.includes(`Q${qn(about)}`) ? `Q${qn(about)}` : undefined }]);
    if (gate.current) await gate.current.p; // asked while the paper was still being read: it is on screen, just waiting
    if (attRef.current?.st === "err") { last({ live: false, err: attRef.current.err || t.retry }); return; }
    try {
      const r = await api("/api/ai/chat", { method: "POST", signal: sig, headers: { "content-type": "application/json" }, body: JSON.stringify({ q: say, history, paper: paperCtx(now, before) }) });
      if (r.status === 401) { setMe(false); last({ live: false }); return; }
      if (!r.ok) { last({ live: false, err: r.status === 429 ? ((await r.json().catch(() => ({}))).error === "soon" ? t.soon : t.chatLimit) : t.retry }); return; }
      const rd = r.body!.getReader(); const dec = new TextDecoder(); let at = 0;
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        md += dec.decode(value, { stream: true });
        if (Date.now() - at > 50) { at = Date.now(); last({ a: md.replace(ERR_MARK, "") }); }
      }
      const broke = md.includes(ERR_MARK); md = md.replace(ERR_MARK, "").trim();
      last({ live: false, a: md, err: !md ? t.retry : broke ? t.cut : "" });
      if (md) saveChat([...chat.filter((c) => c.a && !c.err).map(({ q, a }) => ({ q, a })), { q, a: md }]);
    } catch { // stopped by the student: what was written so far stays
      if (!sig.aborted) last({ live: false, err: t.retry }); else if (md.trim()) last({ live: false, a: md.replace(ERR_MARK, "") }); else setChat((c) => c.slice(0, -1));
    }
  };
  /** The whole conversation, kept so it can be reopened from Recent on any device. Best effort: a chat that can't be
   *  saved still shows on screen. */
  const saveChat = (turns: { q: string; a: string }[]) => {
    if (!turns.length) return;
    const id = (chatId.current ||= crypto.randomUUID());
    const first = turns[0].q.replace(/\s+/g, " ").trim();
    const title = (first.length > 60 ? `${first.slice(0, 60)}…` : first) || "Chat with Revi";
    void api("/api/revi/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, turns }) }).catch(() => {});
    void api("/api/revi/history", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "chat", id, title, total: turns.length, answered: turns.length }) }).catch(() => {});
    setHist((h) => [{ id, kind: "chat" as const, title, total: turns.length, answered: turns.length, updated_at: new Date().toISOString() }, ...(h || []).filter((x) => x.id !== id)]);
  };
  // a new question goes to the bottom; while its answer is written the view follows, unless the student has scrolled up
  useEffect(() => { const m = mainRef.current; if (chat.length && talk && m) m.scrollTo({ top: m.scrollHeight, behavior: "smooth" }); }, [chat.length, view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const m = mainRef.current; if (talk && m && m.scrollHeight - m.scrollTop - m.clientHeight < 180) m.scrollTop = m.scrollHeight; }, [chat]); // eslint-disable-line react-hooks/exhaustive-deps
  const qn = (q: Q) => q.n.replace(/^Q\.?\s*/i, "");
  const inLang = lang === "hi" ? "Hindi" : "English";
  const simply = (q: Q) => { if (!chatLive) void ask(t.saySimple(qn(q)), undefined, q, `Explain question ${qn(q)} and its answer in the simplest words, in ${inLang}, as if I am learning it for the first time. Keep it short.`); };
  const point = (q: Q, mode: "ask" | "mine") => { setFocus({ q, mode }); msgIn.current?.focus(); };
  const copyChat = async (i: number, a: string) => { const mark = (copied: boolean) => setChat((c) => c.map((x, k) => (k === i ? { ...x, copied } : x))); try { await navigator.clipboard.writeText(a); mark(true); setTimeout(() => mark(false), 1600); } catch { /* ignore */ } };
  // typed or spoken: always a chat message. (It used to search the open paper for a matching question and refuse
  // anything it couldn't match, which stopped students simply asking about the paper.)
  const submit = (text: string) => {
    const s = text.trim(); if (!s || chatLive) return;
    // the attached paper travels up into the thread with the question it was asked about (as ChatGPT does), so the
    // box is clear again; Revi still has it as context, it is just no longer sitting over the box
    const file = att && att.st !== "err" && !att.docked ? att.name : undefined;
    if (file) setAtt((a) => (a ? { ...a, docked: true } : a));
    const f = focus; buzz(8); setMsg(""); setFocus(null);
    void ask(s, file, f?.q, f?.mode === "mine" ? `Mark my answer to question ${qn(f.q)} like a fair examiner${f.q.marks ? `, out of ${f.q.marks}` : ""}. Start with the marks in bold. Then what I got right, what is missing or wrong, and how to get full marks. Short points, in ${inLang}.\n\nMy answer:\n${s.slice(0, 2400)}` : s);
  };
  const msgRef = useRef(msg); msgRef.current = msg;
  const send = (e: React.FormEvent) => { e.preventDefault(); if (recRef.current) { micCue(false); recRef.current.stop(); return; } if (!rec) submit(msg); };
  // the box grows a line at a time as the student types (up to the CSS max-height), and shrinks back when it's cleared
  const msgIn = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const el = msgIn.current; if (!el) return; el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; el.style.overflowY = el.scrollHeight > el.clientHeight + 1 ? "auto" : "hidden"; }, [msg]);
  // the + in the box: add a paper (photos or PDF) or scan it, before any paper is open
  const [add, setAdd] = useState(false);
  useEffect(() => {
    if (!add) return; const off = (e: PointerEvent) => { if (!(e.target as Element).closest?.(".rv-add")) setAdd(false); };
    document.addEventListener("pointerdown", off); return () => document.removeEventListener("pointerdown", off);
  }, [add]);
  // Revi's mic: a short clip (20 seconds at most) that stops by itself 1.5 seconds after the student goes quiet. While they speak,
  // the browser's own speech recognition (where there is one) shows the words in the box as they come; when they stop,
  // app/api/ai/hear writes the clip out properly (Hindi and mixed too), tidied (lib/speech), into the box to check and send.
  const [rec, setRec] = useState<"" | "on" | "busy">(""); const [note, setNote] = useState("");
  const recRef = useRef<{ stop(): void } | null>(null); const dropRef = useRef(false);
  // phones and tablets beep themselves when speech recognition starts and stops, so a chime of ours on top clashed: a buzz there
  const micCue = (on: boolean) => { if (matchMedia("(pointer: coarse)").matches) buzz(10); else sfx(on ? "micOn" : "micOff"); };
  const canMic = typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
  const mic = async () => {
    if (rec === "on") { micCue(false); recRef.current?.stop(); return; } if (rec) return;
    setNote(""); micCue(true); // before the mic opens, so the chime isn't in the clip
    // the words as they're said (Chrome, Edge, Safari), started before the recorder: a phone gives the mic to whoever asks first.
    // A phone also ends it after each phrase, so it starts again (keeping what was said) until the clip stops.
    type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
    type Rec = { lang: string; interimResults: boolean; continuous: boolean; onresult: (e: Heard) => void; onerror: (e: { error?: string }) => void; onend: () => void; start(): void; stop(): void; abort(): void };
    const W = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const SR = W.SpeechRecognition || W.webkitSpeechRecognition; let sr: Rec | null = null, live = "", done = "", on = true;
    const before = msgRef.current.trim(), join = (x: string) => (before && x ? `${before} ${x}` : before || x);
    // Phones and tablets give the mic to one listener only, so the two can't run together. The phone's own recognition
    // used to listen there, writing the words as they were said — but it mishears far more than Whisper does
    // (app/api/ai/hear, which is told the subject and the language), so the clip is what a touch screen sends too.
    // The live words are the price; the student sees "Listening…" and then "Writing…" instead.
    if (SR && !matchMedia("(pointer: coarse)").matches) try {
      sr = new SR(); sr.lang = lang === "hi" ? "hi-IN" : "en-IN"; sr.interimResults = true; sr.continuous = true;
      sr.onresult = (e) => { live = `${done} ${Array.from(e.results, (r) => r[0].transcript).join("")}`.trim(); setMsg(join(live)); };
      sr.onend = () => { done = live; if (on) try { sr!.start(); } catch { /* already going */ } };
      sr.onerror = () => {}; sr.start();
    } catch { sr = null; }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { on = false; sr?.abort(); setNote(t.micNo); return; }
    // 32 kbps lost the ends of words; 20 s at 48 kbps is ~120 KB, well under the route's limit
    const mr = new MediaRecorder(stream, { audioBitsPerSecond: 48000 }); const parts: Blob[] = []; recRef.current = mr;
    const stop = () => { if (mr.state === "recording") mr.stop(); };
    const cap = setTimeout(stop, 20_000);
    // quiet for 1.5 s after speaking (or nothing said in 7 s) stops it; "loud" is measured against the room's own hum
    let ac: AudioContext | null = null, tick: ReturnType<typeof setInterval> | undefined;
    try {
      ac = new AudioContext(); const an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize); let floor = 0, n = 0, spoke = false, quiet = 0; const t0 = Date.now();
      tick = setInterval(() => {
        an.getFloatTimeDomainData(buf); let sum = 0; for (const v of buf) sum += v * v; const lvl = Math.sqrt(sum / buf.length);
        if (n < 4) { floor = Math.max(floor, lvl); n++; return; }
        if (lvl > Math.max(0.02, floor * 2.5)) { spoke = true; quiet = 0; } else quiet += 100;
        if ((spoke && quiet >= 1500) || (!spoke && Date.now() - t0 > 7000)) { micCue(false); stop(); }
      }, 100);
    } catch { /* no Web Audio: the student stops it, or the 20 seconds do */ }
    mr.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    mr.onstop = async () => {
      clearTimeout(cap); clearInterval(tick); void ac?.close().catch(() => {}); on = false; sr?.abort();
      stream.getTracks().forEach((x) => x.stop()); recRef.current = null;
      if (dropRef.current) { dropRef.current = false; setMsg(before); setRec(""); return; } // Revi was closed mid-clip: nothing is sent
      const blob = new Blob(parts, { type: mr.mimeType || "audio/webm" });
      const fallback = (why: string) => { const l = tidySpeech(live); setMsg(join(l)); if (!l) setNote(why); };
      if (blob.size < 1000) { setRec(""); fallback(t.micEmpty); return; }
      setRec("busy");
      try {
        const tok = (await client.auth.getSession())?.data.session?.access_token;
        const r = await fetch(`/api/ai/hear?lang=${lang}`, { method: "POST", headers: { "content-type": blob.type, ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: blob });
        const j = (await r.json().catch(() => ({}))) as { text?: string; error?: string };
        // into the box, tidied, to check and send; no focus, so the phone keyboard doesn't jump up
        if (j.text) setMsg(join(tidySpeech(j.text)));
        else fallback(j.error === "limit" ? t.micLimit : j.error === "empty" ? t.micEmpty : t.micFail);
      } catch { fallback(t.micFail); }
      setRec("");
    };
    mr.start(); setRec("on");
  };
  useEffect(() => { if (!open && recRef.current) { dropRef.current = true; recRef.current.stop(); } }, [open]);
  const anyBusy = Object.values(st).some((s) => s.busy || s.live);
  const pct = prog && prog.total ? Math.round((prog.done / prog.total) * 100) : 0;

  return (
    <>
      <div className={`rv-dock${pagePaper ? "" : " any"}${open ? " hid" : ""}${away && !nudge ? " away" : ""}`}>
        {nudge && !open && <div className="rv-nudge" role="status"><button type="button" onClick={() => { quiet(); setOpen(true); }}>{t.nudge}</button><button type="button" className="rv-nudge-x" aria-label={t.nudgeX} onClick={quiet}>{X}</button></div>}
        <button ref={fabRef} type="button" className="rv-fab" aria-label={pagePaper ? t.fabPaper : t.fabAny} title={pagePaper ? t.fabPaper : t.fabAny} aria-haspopup="dialog" aria-expanded={open} onClick={() => { quiet(); setOpen(true); }}>
          <ReviMark size={56} mode={anyBusy || state === "loading" ? "think" : "still"} /><span className="rv-fab-tag">Revi</span>
        </button>
      </div>
      {ready && open && createPortal(
        <div className="rv-wrap" onClick={close}>
          <section ref={sheetRef} className={`rv-sheet${me ? " with-side" : ""}${me && !side ? " folded" : ""}${resizing ? " resizing" : ""}`} style={me ? ({ "--rv-side-w": `${sideW}px` } as React.CSSProperties) : undefined} role="dialog" aria-modal="true" aria-labelledby="rv-h" onClick={(e) => e.stopPropagation()}>
            {me && <aside className="rv-side" aria-label={t.recent}>
              <div className="rv-side-top">
                <button type="button" className="rv-x rv-fold" aria-label={side ? t.hideRecent : t.showRecent} aria-expanded={side} title={`${side ? t.hideRecent : t.showRecent} (Ctrl .)`} onClick={flipSide}>{Panel(side)}</button>
                {!pagePaper && <button type="button" className="rv-new" aria-label={t.newP} title={t.newP} onClick={() => { halt(); reset(); setShowHist(false); }}>{Plus}<span>{t.newP}</span></button>}
                {!side && !!hist?.length && <button type="button" className="rv-x rv-fold-n" aria-label={t.showRecent} title={t.showRecent} onClick={flipSide}>{Clock}<em>{hist.length}</em></button>}
              </div>
              <div className="rv-side-list">
                <b className="rv-side-cap">{t.recent}</b>
                {hist === null ? <p className="rv-hist-none"><i className="rv-mdwait"><i /><i /><i /></i></p> : recent}
              </div>
            </aside>}
            {/* computers: the list's edge, like a desktop app's sidebar — hover shows a line; drag to widen or narrow the list,
                click to fold or open it; Enter / Space work from the keyboard */}
            {me && <button type="button" className="rv-edge" aria-label={side ? t.hideRecent : t.showRecent} aria-expanded={side} title={`${side ? t.hideRecent : t.showRecent} (Ctrl .)`}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); edge.current = { x: e.clientX, w: sideW, moved: false }; }}
              onPointerMove={(e) => edgeMove(e.clientX)}
              onPointerUp={(e) => edgeUp(e.clientX)}
              onPointerCancel={() => { edge.current = null; setResizing(false); }}
              onDoubleClick={() => keepW(SIDE_W)}
              onClick={(e) => { if (e.detail === 0) flipSide(); }} />}
            <div className="rv-col">
            <div className="rv-top" {...handle}>
            <div className="rv-pull" aria-hidden="true"><span className="rv-grip" /></div>
            <header className="rv-head">
              <div className={me ? "rv-title has-pill" : "rv-title"}><ReviMark size={36} /><span className="rv-tt"><h2 id="rv-h">Revi</h2><span>{t.who}</span></span></div>
              {/* phones: where the title was, one pill — Recent (with how many) or, inside it, back to the answers */}
              {me && <button type="button" className={`rv-hpill${showHist ? " on" : ""}`} aria-pressed={showHist} onClick={() => setShowHist((x) => !x)}>
                {showHist ? <>{Back}{t.back}</> : <>{Clock}{t.recent}{!!hist?.length && <em>{hist.length}</em>}</>}</button>}
              <button type="button" className="rv-x" aria-label={t.close} onClick={close}>{X}</button>
            </header>
            </div>

            {showHist && <div className="rv-main rv-hist-view"><div className="rv-side-h"><b>{t.recent}</b>{!pagePaper && <button type="button" className="rv-new" onClick={() => { halt(); reset(); setShowHist(false); }}>{Plus}{t.newP}</button>}</div>{hist === null ? null : recent}</div>}
            {!showHist && me && !!qs?.length && !att && !!chat.length && <div className="rv-tabs" role="tablist" aria-label="Revi">
              {(["key", "chat"] as const).map((v) => <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}>{v === "key" ? t.answers : t.chatTab}<em>{v === "key" ? qs.length : chat.length}</em></button>)}
            </div>}
            {!showHist && me && state === "idle" && qs && qs.length > 0 && !att && !talk && <div className="rv-bar">
              <div className="rv-count"><b>{running ? t.answering(done, qs.length) : done === qs.length ? t.allDone(qs.length) : t.answered(done, qs.length)}</b><span className="rv-track"><i style={{ width: `${(done / qs.length) * 100}%` }} /></span></div>
              {pass?.via && <span className={`rg-pill${pass.via === "free" ? "" : " ok"}`}>{pass.via === "free" ? t.left(Math.max(0, pass.of - pass.n)) : t.unlocked}</span>}
              <button type="button" className="rv-link" aria-pressed={hidden} onClick={flipHidden}>{hidden ? t.showAll : t.hideAll}</button>
              {running ? <button type="button" className="rv-stop" onClick={halt}>{Stop}{t.pause}</button>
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

            <div className="rv-main" ref={mainRef} hidden={showHist}>
              {me === false && <div className="rv-hello rv-door">
                <ReviMark size={84} tile={false} />
                <h3>{t.signT}</h3><p>{t.signS}</p>
                <div className="rv-pick">
                  <a className="rv-btn big" href={`/account?mode=signin&next=${encodeURIComponent(typeof location !== "undefined" ? location.pathname : "/")}`}>{t.signIn}</a>
                  <a className="rv-btn big ghost" href={`/account?mode=signup&next=${encodeURIComponent(typeof location !== "undefined" ? location.pathname : "/")}`}>{t.signUp}</a>
                </div>
                <div className="rv-sample"><span className="rv-n">Q1</span><p className="rv-qt">{t.sampleQ}</p><div className="rv-ans"><Md text={t.sampleA} /></div></div>
              </div>}
              {me !== false && <>
              {state === "loading" && !talk && <div className="rv-read">
                <ReviMark size={84} mode="think" tile={false} />
                <b>{paperId ? t.readingPaper : t.readingYours}</b>
                <div className="rv-tapebar" aria-hidden="true"><i style={{ width: prog?.total ? `${Math.max(6, pct)}%` : undefined }} className={prog?.total ? "" : "loop"} /></div>
                {prog && !prog.total && prog.done > 0 ? <span className="rv-muse" aria-live="polite">{t.foundN(prog.done)}</span> : <Musing hi={lang === "hi"} />}
                <button type="button" className="rv-stop" onClick={halt}>{Stop}{t.stopRead}</button>
              </div>}
              {state === "stopped" && !talk && <div className="rv-note"><ReviMark size={72} tile={false} />{t.stopped}<button type="button" className="rv-btn ghost" onClick={goOn}>{paperId || up ? t.goOn : t.retry}</button></div>}

              {/* before any paper: a hello, then the chat; papers are added with the + in the box */}
              {!paperId && me && state === "idle" && qs === null && !chat.length && <div className={`rv-hello rv-start${att ? " away" : ""}`} aria-hidden={att ? true : undefined}>
                {/* the glow eases in: a still copy on top fades away over a couple of seconds, so it never starts with a jump */}
                <span className="rv-ease"><ReviMark size={68} mode="think" tile={false} /><ReviMark size={68} tile={false} /></span>
                <h3>{t.hello}</h3><p>{t.helloS}</p>
                {/* popular papers under the hello, in a fixed-height box of their own that scrolls inside, faded at the top and bottom:
                    the hello never moves, not while the list loads nor while the student types; it goes when a question is sent */}
                {/* a popular paper opens here in the chat, the same way a Recent one does — the student stays in Revi */}
                {/* a few ways in, each leaving a sentence for the student to finish */}
                <div className="rv-starts">{t.starts.map(([label, seed]) => (
                  seed[0] === "/" ? <a key={label} href={seed}>{label}</a>
                  : <button key={label} type="button" onClick={() => { setMsg(seed); msgIn.current?.focus(); }}>{label}</button>))}</div>
              </div>}
              {me && talk && <ol className="rv-chat">{chat.map((c, i) => <li key={i}>
                {c.file && <span className="rv-filed">{c.thumb ? <img src={c.thumb} alt="" /> : Doc}<b>{c.file}</b></span>}
                <p className="rv-you">{c.tag && <span className="rv-n">{c.tag}</span>}{c.q}</p>
                <div className={`rv-ans${c.live ? " live" : ""}`} aria-live={c.live ? "polite" : undefined}>
                  {c.a ? <Md text={c.a} /> : c.live && <p className="rv-mdwait" aria-label={t.busy}><i /><i /><i /></p>}
                  {c.err && <p className="rv-err">{c.err}</p>}
                  {c.a && !c.live && <div className="rv-acts"><button type="button" onClick={() => void copyChat(i, c.a)}>{c.copied ? t.copied : t.copy}</button></div>}
                </div>
                {i === chat.length - 1 && c.a.length > 120 && !c.live && !c.err && <div className="rv-next">{t.next.map(([label, say]) => <button key={label} type="button" onClick={() => void ask(say)}>{label}</button>)}</div>}
              </li>)}</ol>}

              {locked && paperId && state === "idle" && <div className="rv-gatebox"><RewardGate kind="revi" paper={paperId} of={locked.of} lang={lang} icon={<ReviMark size={44} />}
                auth={async (): Promise<Record<string, string>> => { const k = (await client.auth.getSession())?.data.session?.access_token; return k ? { authorization: `Bearer ${k}` } : {}; }}
                onOpen={() => { setLocked(null); setQs(null); started.current = ""; void load(); }} /></div>}
              {state === "scan" && !talk && <div className="rv-note"><ReviMark size={72} tile={false} />{t.scan}</div>}
              {state === "error" && !talk && <div className="rv-note"><ReviMark size={72} tile={false} />{err || t.retry}<button type="button" className="rv-btn ghost" onClick={paperId ? load : reset}>{t.retry}</button></div>}
              {state === "idle" && qs && !qs.length && !att && <div className="rv-note"><ReviMark size={72} tile={false} />{t.none}</div>}

              {state === "idle" && qs && qs.length > 0 && !att && !talk && <ol className="rv-sheetlist">{qs.map((q, i) => { const s = st[q.key] || {}; const head = i === 0 || qs[i - 1].section !== q.section; const shut = hidden && !peek[q.key]; return (
                <li key={q.key} className="rv-q" data-key={q.key}>
                  {head && q.section && <h3 className="rv-sec">{q.section}</h3>}
                  <div className="rv-qrow">
                    <span className="rv-n">Q{q.n.replace(/^Q\.?\s*/i, "")}</span>
                    <div className="rv-qmain">
                      <p className="rv-qt">{qText(q)}</p>
                      {q.options?.length ? <ol className={ownLabels(q.options) ? "rv-opts own" : "rv-opts"} type="a">{q.options.map((o, k) => <li key={k}>{optText(o, k)}</li>)}</ol> : null}
                      <div className="rv-qfoot">
                        {q.marks ? <span className="rv-meta">{t.marks(q.marks)}</span> : null}{q.figure && <span className="rv-meta">{t.fig}</span>}
                      </div>
                      {shut && <div className="rv-try">
                        <button type="button" className="rv-btn ghost" onClick={() => point(q, "mine")}>{t.mine}</button>
                        <button type="button" className="rv-link" onClick={() => setPeek((p) => ({ ...p, [q.key]: true }))}>{t.again}</button></div>}
                      {s.busy && !shut && <div className="rv-ans"><span className="rv-lbl">{t.ans}</span><p className="rv-mdwait" aria-label={t.busy}><i /><i /><i /></p></div>}
                      {s.a && !shut && <div className={`rv-ans${s.live ? " live" : ""}`} aria-live={s.live ? "polite" : undefined}>
                        <span className="rv-lbl">{t.ans}</span>
                        {s.a.md !== undefined ? <Md text={s.a.md} /> : <>
                          <Md text={s.a.answer || ""} reveal={s.fresh} />
                          {!!s.a.steps?.length && <div className="rv-work"><span className="rv-lbl">{t.how}</span><ol className="rv-steps">{s.a.steps.map((x, k) => <li key={k}><Md text={x} reveal={s.fresh} from={4 + k} /></li>)}</ol></div>}
                          {s.a.tip && <aside className="rv-tip"><b>{t.tip}</b><Md text={s.a.tip.replace(/^\s*(remember|tip|note|याद रखें)\s*[:\-–—]\s*/i, "")} /></aside>}
                        </>}
                        {!s.live && <div className="rv-acts">
                          <button type="button" className="k" onClick={() => simply(q)}>{t.simple}</button>
                          <button type="button" className="k" onClick={() => point(q, "ask")}>{t.more}</button>
                          <button type="button" className="k" onClick={() => point(q, "mine")}>{t.mine}</button>
                          <button type="button" onClick={() => copy(q, s.a!)}>{s.copied ? t.copied : t.copy}</button>
                          <button type="button" disabled={s.reported} onClick={() => report(q)}>{s.reported ? t.reported : t.report}</button>
                        </div>}
                      </div>}
                      {s.err && !s.busy && !s.live && <p className="rv-err">{s.err} <button type="button" className="rv-link" onClick={() => void solve(q)}>{t.retry}</button></p>}
                    </div>
                  </div>
                </li>); })}</ol>}

              {!paperId && state === "idle" && qs && !att && !talk && <button type="button" className="rv-btn ghost rv-again" onClick={reset}>{t.another}</button>}
              </>}
            </div>
            {!showHist && me && state === "idle" && (qs?.length || (!paperId && !up && qs === null)) ? <div className="rv-cmp">
              {!!qs?.length && !msg && !focus && !talk && secs.length > 1 && <nav className="rv-sugg" aria-label={t.secs}>{secs.map((x) => <button key={x} type="button" onClick={() => go(qs.find((q) => q.section === x)!, false)}>{short(x)}</button>)}</nav>}
              {note && <p className="rv-miss" role="status">{note}</p>}
              <form className={`rv-box${rec === "on" ? " rec" : ""}`} onSubmit={send}>
                {focus && <span className="rv-about"><span className="rv-n">Q{qn(focus.q)}</span><b>{focus.mode === "mine" ? t.mine : t.more}</b>
                  <button type="button" aria-label={t.drop} title={t.drop} onClick={() => setFocus(null)}>{X}</button></span>}
                {att && !att.docked && <span className={`rv-att ${att.st}`}>
                  <span className="rv-att-pic">
                    {att.thumb ? <img src={att.thumb} alt="" /> : <span className="rv-att-doc">{Doc}</span>}
                    <em className="rv-att-tag">{att.pdf ? "PDF" : "IMG"}</em>
                    {att.st === "reading" && <span className="rv-att-wait" role="status" aria-label={t.attReading}><i /></span>}
                  </span>
                  {att.st !== "reading" && <button type="button" className="rv-att-x" aria-label={t.del}
                    onClick={() => { setAtt(null); setQs(null); setUp(""); setSt({}); }}>
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>}
                  <span className="rv-att-t"><b>{att.name}</b><small>{att.st === "reading" ? t.attReading : att.st === "err" ? (att.err || t.retry) : t.attReady(att.n || 0)}</small></span>
                  <button type="button" aria-label={t.attDrop} title={t.attDrop} onClick={() => { halt(); setAtt(null); setQs(null); setUp(""); setSt({}); setProg(null); setState("idle"); }}>{X}</button>
                </span>}
                {!paperId && !up && qs === null && !att && <span className="rv-add">
                  <button type="button" className="rv-plus" aria-label={t.add} title={t.add} aria-haspopup="menu" aria-expanded={add} onClick={() => setAdd((x) => !x)}>{Plus}</button>
                  {add && <span className="rv-add-menu" role="menu" aria-label={t.add} onKeyDown={(e) => { if (e.key === "Escape") setAdd(false); }}>
                    <button type="button" role="menuitem" onClick={() => { setAdd(false); fileIn.current?.click(); }}>{Doc}<span><b>{t.pick}</b><small>{t.tips.join(" · ")}</small></span></button>
                    <button type="button" role="menuitem" className="rv-add-cam" onClick={() => { setAdd(false); camIn.current?.click(); }}>{Cam}<span><b>{t.cam}</b></span></button>
                  </span>}
                  <input ref={fileIn} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
                  <input ref={camIn} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
                </span>}
                <span className="rv-field">
                  <textarea ref={msgIn} rows={1} value={msg} readOnly={!!rec} onChange={(e) => { setMsg(e.target.value); setNote(""); }}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
                    aria-label={qs?.length ? t.paperPh : t.findPh} enterKeyHint="send" />
                  {/* the hint, drawn over the empty box so a long one ends in "…" (a textarea's own placeholder can't) */}
                  {!msg && <span className={`rv-ph${rec === "busy" ? " soft" : ""}`} aria-hidden="true">{rec === "on" ? t.listening : rec === "busy" ? t.hearing : focus ? (focus.mode === "mine" ? t.minePh : t.morePh)(qn(focus.q)) : qs?.length ? t.paperPh : t.findPh}</span>}
                </span>
                {canMic && <button type="button" className={`rv-mic${rec === "on" ? " on" : ""}`} aria-pressed={rec === "on"} aria-busy={rec === "busy"} disabled={rec === "busy"} aria-label={rec === "on" ? t.micStop : rec === "busy" ? t.hearing : t.mic} title={rec === "on" ? t.micStop : t.mic} onClick={() => void mic()}>{Mic}</button>}
                {chatLive ? <button type="button" className="rv-send" aria-label={t.pause} title={t.pause} onClick={() => chatCtl.current.abort()}>{Stop}</button>
                  : <button type="submit" className="rv-send" aria-label={t.send} disabled={!msg.trim() || rec === "busy"}>{Send}</button>}
              </form>
            </div> : null}
            <footer className="rv-foot">{t.foot}</footer>
            </div>
          </section>
        </div>, document.body)}
    </>
  );
}
