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
    fabPaper: "Ask Revi about this paper", fabAny: "Ask Revi — the answer key for any paper", 
    nudge: "Stuck on a question? Ask me.", nudgeX: "Dismiss",
    pause: "Stop", back: "Answers", recent: "Recent", noRecent: "Papers you use Revi on show up here.", del: "Remove", ofN: (a: number, b: number) => `${a} of ${b} answered`, nQs: (n: number) => `Chat · ${n} question${n === 1 ? "" : "s"}`, stopped: "Stopped. Pick up where Revi left off whenever you like.", goOn: "Continue reading", fmt: { pdf: "PDF document", word: "Word document", text: "Plain text" }, yours: "Your paper", left: (n: number) => `${n} free left today`, unlocked: "Unlocked",
    simple: "Explain simply", more: "Ask about it", mine: "Check my answer", answers: "Answers", chatTab: "Chat", hideAll: "Hide answers", showAll: "Show answers",
    morePh: (n: string) => `Ask anything about Q${n}`, minePh: (n: string) => `Type or say your answer to Q${n}`, drop: "Not about this question",
    saySimple: (n: string) => `Explain Q${n} simply`, next: [["Simpler", "Explain that again in simpler words"], ["An example", "Give me one example"], ["Test me", "Ask me one question to check I understood"]] as [string, string][],
    sampleQ: "State Ohm\u2019s law. A 6 V battery drives 2 A through a wire. Find its resistance.", sampleA: "**Ohm\u2019s law:** at a constant temperature, the current in a conductor is proportional to the voltage across it, so $V = IR$.\n\n$$R = \\frac{V}{I} = \\frac{6}{2}$$\n\n**R = 3 Ω**",
    repeats: "Repeated questions", solve: "Solve this", explainIt: "Explain this", everyQ: "Answer every question", fileBad: "Add photos or a PDF.", fileMax: "Only the first 10 photos were added.", pillFile: "Photo or PDF", pillTopic: "Explain a topic", topicSeed: "Explain ",
    menu: "More", goTo: "Go to", saveAs: "Save all answers", ofAll: (a: number, b: number) => `Answering ${a} of ${b}`, cancel: "Cancel", newChat: "New chat", ask2: "Ask", check2: "Check mine", withFile: "Ask about this, or just send",
    busy: "Working it out…", again: "Show answer",
    how: "How to get there", cut: "The answer stopped early. Tap Ask Revi to try again.", tip: "Remember", copy: "Copy", copied: "Copied", report: "Wrong answer?", reported: "Thanks — flagged for a recheck",
    foot: "Revi can be wrong. Check important answers.",
    paperPh: "Ask about this paper, or anything else", findPh: "Ask any study question",
    send: "Send", mic: "Speak your question", micStop: "Stop and write it down", hearing: "Just a moment…", listening: "Listening…",
    micNo: "Allow the microphone to speak your question.", micEmpty: "I didn't catch that. Try again, a little closer.", micLimit: "That's all the voice input for today. You can still type.", micFail: "Voice input didn't work just now. Try again, or type it.", 
    readingPaper: "Reading this paper", readingYours: "Reading your paper",
    scan: "This paper has no file I can read.", none: "I couldn't find any questions here. Clearer photos usually help.", retry: "Try again",
    fig: "has a diagram", close: "Close", marks: (n: number) => `${n} mark${n === 1 ? "" : "s"}`,
    hello: "What are you studying?", 
    add: "Add a paper", soon: "That's a lot at once. Wait 10 minutes, then ask again.", foundN: (n: number) => `Found ${n} question${n === 1 ? "" : "s"}`, chatLimit: "That's all the questions for today. Come back tomorrow.",
    cam: "Scan with camera", pick: "Upload a paper", tips: ["Photos or PDF", "up to 10 pages"],
    pages: "pages", 
    signT: "Sign in to use Revi", signS: REWARDS ? `Free for ${FREE.revi} new papers a day.` : "Revi is free for every Rewind student. Sign in once and it works on any paper.", signIn: "Sign in", signUp: "Create a free account", tooBig: "That PDF is too big — try photos of the pages instead.",
  },
  hi: {
    fabPaper: "इस पेपर के बारे में Revi से पूछें", fabAny: "Revi से पूछें — किसी भी पेपर की उत्तर कुंजी", 
    nudge: "किसी प्रश्न पर अटके हैं? मुझसे पूछें।", nudgeX: "हटाएँ",
    pause: "रोकें", back: "उत्तर", recent: "हाल के", noRecent: "जिन पेपरों पर आप Revi चलाएँगे, वे यहाँ दिखेंगे।", del: "हटाएँ", ofN: (a: number, b: number) => `${b} में से ${a} हल`, nQs: (n: number) => `चैट · ${n} सवाल`, stopped: "रोक दिया। जब चाहें, वहीं से आगे बढ़ें।", goOn: "पढ़ना जारी रखें", fmt: { pdf: "PDF फ़ाइल", word: "Word फ़ाइल", text: "सादा टेक्स्ट" }, yours: "आपका पेपर", left: (n: number) => `आज ${n} फ़्री बाकी`, unlocked: "अनलॉक",
    simple: "आसान भाषा में", more: "इसके बारे में पूछें", mine: "मेरा उत्तर जाँचें", answers: "उत्तर", chatTab: "चैट", hideAll: "उत्तर छिपाएँ", showAll: "उत्तर दिखाएँ",
    morePh: (n: string) => `Q${n} के बारे में कुछ भी पूछें`, minePh: (n: string) => `Q${n} का अपना उत्तर लिखें या बोलें`, drop: "इस सवाल के बारे में नहीं",
    saySimple: (n: string) => `Q${n} आसान भाषा में समझाएँ`, next: [["और आसान", "इसे और आसान शब्दों में समझाएँ"], ["एक उदाहरण", "एक उदाहरण दें"], ["मुझे परखें", "मुझसे एक सवाल पूछें ताकि पता चले मैं समझा या नहीं"]] as [string, string][],
    sampleQ: "ओम का नियम लिखिए। 6 V की बैटरी एक तार में 2 A धारा भेजती है। तार का प्रतिरोध ज्ञात कीजिए।", sampleA: "**ओम का नियम:** ताप स्थिर रहे तो चालक में धारा उसके सिरों के वोल्टेज के समानुपाती होती है, यानी $V = IR$.\n\n$$R = \\frac{V}{I} = \\frac{6}{2}$$\n\n**R = 3 Ω**",
    repeats: "बार-बार आने वाले सवाल", solve: "इसे हल करें", explainIt: "इसे समझाएँ", everyQ: "हर सवाल का उत्तर दें", fileBad: "फ़ोटो या PDF जोड़ें।", fileMax: "सिर्फ़ पहली 10 फ़ोटो जोड़ी गईं।", pillFile: "फ़ोटो या PDF", pillTopic: "कोई टॉपिक समझाएँ", topicSeed: "समझाएँ: ",
    menu: "और", goTo: "यहाँ जाएँ", saveAs: "सारे उत्तर सेव करें", ofAll: (a: number, b: number) => `${b} में से ${a} हल हो रहे हैं`, cancel: "रद्द करें", newChat: "नई चैट", ask2: "पूछें", check2: "मेरा जाँचें", withFile: "इसके बारे में पूछें, या ऐसे ही भेजें",
    busy: "सोच रहा है…", again: "उत्तर देखें",
    how: "कैसे हल करें", cut: "उत्तर बीच में रुक गया। फिर से Revi से पूछें।", tip: "याद रखें", copy: "कॉपी", copied: "कॉपी हुआ", report: "उत्तर गलत है?", reported: "धन्यवाद — दोबारा जाँचेंगे",
    foot: "Revi से गलती हो सकती है। ज़रूरी उत्तर मिला लें।",
    paperPh: "इस पेपर के बारे में पूछें, या कुछ और", findPh: "पढ़ाई का कोई भी सवाल पूछें",
    send: "भेजें", mic: "बोलकर पूछें", micStop: "रोकें और लिखें", hearing: "एक पल…", listening: "सुन रहे हैं…",
    micNo: "बोलकर पूछने के लिए माइक की अनुमति दें।", micEmpty: "सुनाई नहीं दिया। थोड़ा पास से फिर कोशिश करें।", micLimit: "आज के लिए बोलकर पूछना पूरा हुआ। आप लिखकर पूछ सकते हैं।", micFail: "अभी बोलकर पूछना नहीं चला। फिर कोशिश करें या लिखें।", 
    readingPaper: "यह पेपर पढ़ रहे हैं", readingYours: "आपका पेपर पढ़ रहे हैं",
    scan: "इस पेपर में पढ़ने लायक फ़ाइल नहीं है।", none: "मुझे यहाँ कोई प्रश्न नहीं मिला। साफ़ फ़ोटो से मदद मिलती है।", retry: "फिर कोशिश करें",
    fig: "चित्र वाला", close: "बंद करें", marks: (n: number) => `${n} अंक`,
    hello: "आज क्या पढ़ रहे हैं?", 
    add: "पेपर जोड़ें", soon: "एक साथ बहुत सारे सवाल हो गए। 10 मिनट रुककर फिर पूछें।", foundN: (n: number) => `${n} सवाल मिले`, chatLimit: "आज के सवाल पूरे हुए। कल फिर आएँ।",
    cam: "कैमरे से स्कैन करें", pick: "पेपर अपलोड करें", tips: ["फ़ोटो या PDF", "10 पेज तक"],
    pages: "पेज", 
    signT: "Revi इस्तेमाल करने के लिए साइन इन करें", signS: REWARDS ? `रोज़ ${FREE.revi} नए पेपर मुफ़्त।` : "Revi हर Rewind स्टूडेंट के लिए मुफ़्त है। एक बार साइन इन करें, हर पेपर पर काम करता है।", signIn: "साइन इन", signUp: "मुफ़्त अकाउंट बनाएँ", tooBig: "PDF बहुत बड़ी है — पेजों की फ़ोटो डालें।",
  },
};

const Mic = <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>;
const Send = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>;
const X = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
const Dots = <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>;
const Copy = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 8.5V7A2.5 2.5 0 0 0 13 4.5H7A2.5 2.5 0 0 0 4.5 7v6A2.5 2.5 0 0 0 7 15.5h1.5" /></svg>;
const Tick = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
const Flag = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 21V4m0 0h11l-2.5 4L17 12H6" /></svg>;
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
  // Photos or a PDF added in the box: there at once, and sent with the next message. docRef is the file the chat is about.
  // shortcut: it goes up again with every follow-up; keep it with the AI service between messages if files get bigger
  type Doc = { name: string; pdf: boolean; files: Blob[]; thumb?: string | null };
  const [doc, setDoc] = useState<Doc | null>(null); const docRef = useRef<Doc | null>(null);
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
  // (a job keeps the signal it began with: Stop puts a fresh controller in place, so looking at ctl.current later would miss it)
  const poll = useCallback(async (url: string) => {
    const sig = ctl.current.signal;
    try { for (let i = 0; i < 80; i++) {
      if (sig.aborted) return;
      const r = await api(url); const j = await reply(r, (n) => setProg({ done: n, total: 0 }));
      if (r.status === 401) { setMe(false); setState("idle"); return; }
      if (!r.ok || j.error) { setErr(j.error || ""); setState("error"); return; }
      if (j.scan) { setState("scan"); return; }
      if (j.locked) { setLocked(j.locked); setState("idle"); return; } // today's free papers are used: the choice shows
      if (j.pass) setPass(j.pass);
      if (!j.pending) { setProg(null); setQs(j.questions || []); if (j.answers) setSt((s) => ({ ...s, ...kept(j.answers) })); setState("idle"); return; }
      setProg({ done: j.done || 0, total: j.total || 0 }); await new Promise((res) => setTimeout(res, 700));
    } } catch (e) { if (sig.aborted) return; throw e; }
    if (!sig.aborted) setState("error");
  }, [api]);
  const load = useCallback(async () => {
    // ad demo mode: the first paper opened in Revi shows the "free papers used" choice, so the ad step can be tried
    if (paperId && adDemo() && demoGateOnce(`revi:${paperId}`)) { setLocked({ ok: false, n: 2, of: 2 }); setState("idle"); return; }
    setState("loading"); setErr(""); setProg(null); const sig = ctl.current.signal;
    try { await poll(`/api/ai?paper=${paperId}`); } catch { if (!sig.aborted) setState("error"); }
  }, [paperId, poll]);
  useEffect(() => { if (me && paperId && open && qs === null && state === "idle" && !locked) load(); }, [me, paperId, open, qs, state, load, locked]);
  const attach = async (list: FileList | null) => {
    const fs = Array.from(list || []); if (!fs.length) return; setNote("");
    const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name); const pdf = fs.find(isPdf);
    if (!pdf && !fs.every((f) => /^image\//.test(f.type))) { setNote(t.fileBad); return; }
    if (pdf && pdf.size > 12_000_000) { setNote(t.tooBig); return; }
    if (!pdf && fs.length > 10) setNote(t.fileMax);
    const files = pdf ? [pdf.type ? pdf : new File([pdf], pdf.name, { type: "application/pdf" })] : await Promise.all(fs.slice(0, 10).map(shrink));
    setDoc({ name: pdf ? pdf.name : fs.length === 1 ? fs[0].name : `${files.length} ${t.pages}`, pdf: !!pdf, files });
    void firstPagePreview(pdf || fs[0]).then((thumb) => setDoc((d) => d && { ...d, thumb })); msgIn.current?.focus();
  };
  // "Answer every question": the added file becomes a paper of its own, read into its questions like any paper on Rewind
  const openDoc = async (d: Doc) => {
    setState("loading"); setErr(""); setProg(null); setNote(""); const sig = ctl.current.signal;
    try {
      const fd = new FormData(); d.files.forEach((f, i) => fd.append("file", f, d.pdf ? d.name : `page-${i + 1}.jpg`));
      const r = await api("/api/ai/upload", { method: "POST", body: fd }); const j = await reply(r, (n) => setProg({ done: n, total: 0 }));
      if (r.status === 401) { setMe(false); setState("idle"); return; }
      if (!r.ok || j.error) { setErr(j.error || ""); setState("error"); return; }
      if (j.questions && !j.questions.length) { setState("idle"); setNote(t.none); return; } // nothing to answer: the file stays in the box, to ask about
      setDoc(null); docRef.current = null; setView("key"); setSt({}); setUp(j.id);
      setUpName(d.pdf ? d.name.replace(/\.pdf$/i, "") : `${t.yours} · ${new Date().toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short" })}`);
      if (j.pending) { setProg({ done: j.done || 0, total: j.total || 0 }); await poll(`/api/ai?upload=${j.id}`); return; }
      setQs(j.questions || []); setState("idle");
    } catch { if (!sig.aborted) setState("error"); }
  };
  const reset = () => { setChat([]); setView("key"); setFocus(null); chatId.current = ""; setLocked(null); setPass(null); setPick(null); setQs(null); setUp(""); setSt({}); setState("idle"); setErr(""); setDoc(null); docRef.current = null; setNote(""); };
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
    patch(q.key, { busy: true, err: "", open: true }); const sig = ctl.current.signal;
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
    } catch { if (sig.aborted) return "stop"; patch(q.key, { busy: false, live: false, err: t.retry }); return "go"; }
  };
  // answers still being written are dropped (a half answer isn't kept); finished ones stay
  const settle = (s: Record<string, St>) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.busy || v.live ? { ...v, busy: false, live: false, a: v.live ? undefined : v.a } : v]));
  // Stop: everything at once — the reading of the paper and every answer being written. What was finished stays.
  const halt = () => {
    stop.current = true; ctl.current.abort(); ctl.current = new AbortController(); setRunning(false); setProg(null);
    setSt(settle);
    if (state === "loading") setState(paperId || up ? "stopped" : "idle"); // a file of their own: back to the box, still added
  };
  const goOn = () => { if (paperId) void load(); else if (up) { setState("loading"); void poll(`/api/ai?upload=${up}`).catch(() => setState("error")); } else reset(); };
  // Each answer is written when its question comes into view, a few at a time, so opening a long paper doesn't spend a
  // day's answers on questions nobody reads. "Save all answers" writes the rest first (all).
  const queue = useRef<Q[]>([]); const lanes = useRef(0); const [paused, setPaused] = useState(false);
  const stRef = useRef(st); stRef.current = st;
  const pump = () => {
    while (lanes.current < 3 && queue.current.length) {
      lanes.current++; void solve(queue.current.shift()!).then((x) => { lanes.current--; if (x === "stop") { queue.current = []; setPaused(true); } else pump(); });
    }
  };
  const want = (q: Q) => { const x = stRef.current[q.key]; if (x?.a || x?.busy || x?.live || x?.err || queue.current.some((y) => y.key === q.key)) return; queue.current.push(q); pump(); };
  const all = async () => {
    if (!qs) return; stop.current = false; setPaused(false); queue.current = []; setRunning(true); const t0 = Date.now();
    const todo = qs.filter((q) => !st[q.key]?.a || st[q.key]?.err); let next = 0;
    const lane = async () => { while (!stop.current && next < todo.length) { if ((await solve(todo[next++])) === "stop") stop.current = true; } };
    await Promise.all([lane(), lane(), lane()]);
    setRunning(false); if (!stop.current && Date.now() - t0 > 2000) sfx("reply"); // the key is ready: once, and only if they waited
  };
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
  const curTitle = () => pick ? pick.title : paperId && typeof document !== "undefined" ? document.title.replace(/\s*\|\s*Rewind$/, "").replace(/\s+Question Paper PDF.*$/i, "").trim() : upNameRef.current || t.yours;
  useEffect(() => { // saved when the list is ready and again whenever answering pauses (finished, stopped)
    if (!me || !cur || !qs?.length || running) return;
    const item = { kind: paperId ? "paper" as const : "upload" as const, id: cur, title: curTitle(), total: qs.length, answered: done };
    const id = setTimeout(() => {
      fetch("/api/revi/history", { method: "POST", headers: { "content-type": "application/json", ...(tokRef.current ? { authorization: `Bearer ${tokRef.current}` } : {}) }, body: JSON.stringify(item) }).catch(() => {});
      setHist((h) => [{ ...item, updated_at: new Date().toISOString() }, ...(h || []).filter((x) => x.id !== item.id)]);
    }, 4000); // once they stop scrolling through it, not at every answer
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
      halt(); setErr(""); setProg(null); setLocked(null); setPass(null);
      setPick(null); setUp(""); setUpName(""); setQs(null); setSt({}); setState("idle");
      void load(); return;
    }
    setView("key"); if (h.id === cur) return;
    if (cur && qs) memo.current.set(cur, { qs, st: settle(st) });
    halt(); setErr(""); setProg(null); setLocked(null); setPass(null);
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
  const [menu, setMenu] = useState(false); const [saving, setSaving] = useState<"pdf" | "word" | "text" | null>(null);
  useEffect(() => {
    if (!menu) return; const off = (e: PointerEvent) => { if (!(e.target as Element).closest?.(".rv-more")) setMenu(false); };
    document.addEventListener("pointerdown", off); return () => document.removeEventListener("pointerdown", off);
  }, [menu]);
  const save = (k: "pdf" | "word" | "text") => { setMenu(false); if (qs && done < qs.length) { setSaving(k); void all(); } else void exportKey(keyOf(), k); };
  useEffect(() => { if (!saving || running) return; if (qs && done === qs.length) void exportKey(keyOf(), saving); setSaving(null); }, [running]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const [chat, setChat] = useState<C[]>([]); const chatLive = !!chat[chat.length - 1]?.live;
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
  const talk = !!chat.length && (view === "chat" || (!paperId && state === "idle" && qs === null));
  const flipHidden = () => { setPeek({}); setHidden((x) => { try { localStorage.setItem("rv-hide", x ? "0" : "1"); } catch { /* fine */ } return !x; }); };
  const last = (v: Partial<C>) => setChat((c) => c.map((x, i) => (i === c.length - 1 ? { ...x, ...v } : x)));
  // With a paper open the chat is about that paper, so its questions go along as context: "explain question 12" then
  // means the paper's question 12. Trimmed, because this rides on every message.
  const qsRef = useRef<typeof qs>(null); qsRef.current = qs;
  // The question it's about goes whole, with the answer Revi gave; the others only as a line each.
  const paperCtx = (about?: Q, before?: Q) => {
    const list = qsRef.current;
    if (!list?.length) return undefined;
    const on = about || before; const a = on && st[on.key]?.a; const num = (x: Q) => x.n.replace(/^Q\.?\s*/i, "");
    const whole = on ? `${about ? "The student is asking about" : "The chat was last about"} question ${num(on)}${on.marks ? ` (${on.marks} marks)` : ""}:\n${on.text.slice(0, 1500)}${on.options?.length ? `\n${on.options.join(" | ").slice(0, 400)}` : ""}${a ? `\nThe answer key says: ${(a.md ?? a.answer ?? "").slice(0, 1100)}` : ""}\n\nThe whole paper:\n` : "";
    let left = 4200 - whole.length;
    const lines = list.map((x) => `${x.n}. ${x.text.replace(/\s+/g, " ").slice(0, 140)}`).filter((l) => (left -= l.length + 1) > 0);
    return `${curTitle()}\n${whole}${lines.join("\n")}`; // only ever called from the browser, so document.title is there
  };
  // about: the question it's about; say: what is sent, when that is more than what the student sees in the chat
  const ask = async (q: string, file?: Doc, about?: Q, say = q) => {
    if (qsRef.current?.length) setView("chat");
    // the question named in the message ("Q3"); one that names none may be following up on the last one
    const now = about || (/\bq(?:uestion)?\.?\s*\d/i.test(q) && qsRef.current ? findQ(qsRef.current, q) : undefined); const before = chat.length ? lastQ.current : undefined; lastQ.current = now || before;
    const sig = (chatCtl.current = new AbortController()).signal; let md = "";
    const history = chat.filter((c) => c.a && !c.err).slice(-4).map(({ q, a }) => ({ q, a }));
    setChat((c) => [...c, { q, a: "", live: true, file: file?.name, thumb: file?.thumb || undefined, tag: about && !q.includes(`Q${qn(about)}`) ? `Q${qn(about)}` : undefined }]);
    if (file) docRef.current = file;
    try {
      const body = JSON.stringify({ q: say, history, paper: paperCtx(now, before) }); const d = qsRef.current?.length ? null : docRef.current;
      const fd = d && new FormData(); if (d && fd) { fd.append("data", body); d.files.forEach((f, i) => fd.append("file", f, d.pdf ? d.name : `page-${i + 1}.jpg`)); }
      const r = await api("/api/ai/chat", { method: "POST", signal: sig, ...(fd ? { body: fd } : { headers: { "content-type": "application/json" }, body }) });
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
  useEffect(() => {
    const m = mainRef.current; if (!open || !me || !m || state !== "idle" || !qs?.length || talk || showHist || running || paused) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { const k = (e.target as HTMLElement).dataset.key!; const q = e.isIntersecting && qs.find((x) => x.key === k); if (q && (!hidden || peek[k])) want(q); }), { root: m, rootMargin: "0px 0px 240px 0px" });
    m.querySelectorAll("[data-key]").forEach((x) => io.observe(x)); return () => io.disconnect();
  }, [open, me, state, qs, talk, showHist, running, paused, hidden, peek]); // eslint-disable-line react-hooks/exhaustive-deps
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
    const s = text.trim() || (doc ? t.solve : ""); if (!s || chatLive) return;
    const f = focus, file = doc || undefined; buzz(8); setMsg(""); setFocus(null); setDoc(null); setNote("");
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
  const pct = prog?.total ? Math.round((prog.done / prog.total) * 100) : 0;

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
          <section ref={sheetRef} className="rv-sheet" role="dialog" aria-modal="true" aria-labelledby="rv-h" onClick={(e) => e.stopPropagation()}>
            <div className="rv-top" {...handle}>
              <div className="rv-pull" aria-hidden="true"><span className="rv-grip" /></div>
              <header className="rv-head">
                {me && <button type="button" className="rv-x" aria-label={showHist ? t.back : t.recent} title={showHist ? t.back : t.recent} aria-pressed={showHist} onClick={() => setShowHist((x) => !x)}>{showHist ? Back : Clock}</button>}
                <h2 id="rv-h">{showHist ? t.recent : cur ? curTitle() : "Revi"}</h2>
                {me && !showHist && !!qs?.length && <span className="rv-more">
                  <button type="button" className="rv-x" aria-label={t.menu} title={t.menu} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((x) => !x)}>{Dots}</button>
                  {menu && <span className="rv-menu" role="menu" aria-label={t.menu} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setMenu(false); } }}>
                    <button type="button" role="menuitem" onClick={() => { setMenu(false); setView("key"); flipHidden(); }}>{hidden ? t.showAll : t.hideAll}</button>
                    <b>{t.saveAs}</b>
                    {(["pdf", "word", "text"] as const).map((k) => <button key={k} type="button" role="menuitem" onClick={() => save(k)}>{t.fmt[k]}</button>)}
                    {secs.length > 1 && <><b>{t.goTo}</b>{secs.map((x) => <button key={x} type="button" role="menuitem" onClick={() => { setMenu(false); setView("key"); setTimeout(() => go(qs.find((q) => q.section === x)!), 60); }}>{short(x)}</button>)}</>}
                    {pass?.via && <small>{pass.via === "free" ? t.left(Math.max(0, pass.of - pass.n)) : t.unlocked}</small>}
                  </span>}
                </span>}
                {me && !showHist && !pagePaper && (!!chat.length || !!cur) && <button type="button" className="rv-x" aria-label={t.newChat} title={t.newChat} onClick={() => { halt(); reset(); }}>{Plus}</button>}
                <button type="button" className="rv-x" aria-label={t.close} onClick={close}>{X}</button>
              </header>
            </div>
            {!showHist && me && !!qs?.length && <div className="rv-tabs" role="tablist" aria-label="Revi">
              {(["key", "chat"] as const).map((v) => <button key={v} type="button" role="tab" aria-selected={(view === "chat") === (v === "chat")} onClick={() => { setView(v); if (v === "chat" && !chat.length) msgIn.current?.focus(); }}>{v === "key" ? t.answers : t.chatTab}</button>)}
              {running && <span className="rv-run" role="status">{t.ofAll(done, qs.length)}<button type="button" aria-label={t.pause} title={t.pause} onClick={halt}>{Stop}</button></span>}
            </div>}

            {showHist && <div className="rv-main rv-hist-view">{hist === null ? <p className="rv-mdwait"><i /><i /><i /></p> : recent}</div>}

            <div className="rv-main" ref={mainRef} hidden={showHist}>
              {me === false && <div className="rv-hello rv-door">
                <ReviMark size={48} tile={false} />
                <h3>{t.signT}</h3><p>{t.signS}</p>
                <div className="rv-pick">
                  <a className="rv-btn big" href={`/account?mode=signin&next=${encodeURIComponent(typeof location !== "undefined" ? location.pathname : "/")}`}>{t.signIn}</a>
                  <a className="rv-btn big ghost" href={`/account?mode=signup&next=${encodeURIComponent(typeof location !== "undefined" ? location.pathname : "/")}`}>{t.signUp}</a>
                </div>
                <div className="rv-sample"><span className="rv-n">Q1</span><p className="rv-qt">{t.sampleQ}</p><div className="rv-ans"><Md text={t.sampleA} /></div></div>
              </div>}
              {me !== false && <>
              {state === "loading" && !talk && <div className="rv-read">
                <ReviMark size={48} mode="think" tile={false} />
                <b>{paperId ? t.readingPaper : t.readingYours}</b>
                <div className="rv-tapebar" aria-hidden="true"><i style={{ width: prog?.total ? `${Math.max(6, pct)}%` : undefined }} className={prog?.total ? "" : "loop"} /></div>
                {prog && !prog.total && prog.done > 0 ? <span className="rv-muse" aria-live="polite">{t.foundN(prog.done)}</span> : <Musing hi={lang === "hi"} />}
                <button type="button" className="rv-stop" onClick={halt}>{t.cancel}</button>
              </div>}
              {state === "stopped" && !talk && <div className="rv-note"><ReviMark size={40} tile={false} />{t.stopped}<button type="button" className="rv-btn ghost" onClick={goOn}>{paperId || up ? t.goOn : t.retry}</button></div>}

              {/* before anything: one line and three ways in */}
              {!paperId && me && state === "idle" && qs === null && !chat.length && <div className="rv-hello rv-start">
                <ReviMark size={44} tile={false} /><h3>{t.hello}</h3>
                <div className="rv-starts">
                  <button type="button" onClick={() => fileIn.current?.click()}>{t.pillFile}</button>
                  <button type="button" onClick={() => { setMsg(t.topicSeed); msgIn.current?.focus(); }}>{t.pillTopic}</button>
                  <a href="/guides">{t.repeats}</a>
                </div>
              </div>}
              {me && view === "chat" && !chat.length && !!qs?.length && <div className="rv-hello rv-start"><ReviMark size={44} tile={false} /><h3>{t.paperPh}</h3></div>}
              {me && talk && <ol className="rv-chat">{chat.map((c, i) => <li key={i}>
                {c.file && <span className="rv-filed">{c.thumb ? <img src={c.thumb} alt="" /> : Doc}<b>{c.file}</b></span>}
                <p className="rv-you">{c.tag && <span className="rv-n">{c.tag}</span>}{c.q}</p>
                <div className={`rv-ans${c.live ? " live" : ""}`} aria-live={c.live ? "polite" : undefined}>
                  {c.a ? <Md text={c.a} /> : c.live && <p className="rv-mdwait" aria-label={t.busy}><i /><i /><i /></p>}
                  {c.err && <p className="rv-err">{c.err}</p>}
                  {c.a && !c.live && <div className="rv-acts"><button type="button" className="i" aria-label={c.copied ? t.copied : t.copy} title={t.copy} onClick={() => void copyChat(i, c.a)}>{c.copied ? Tick : Copy}</button></div>}
                </div>
                {i === chat.length - 1 && c.a.length > 120 && !c.live && !c.err && <div className="rv-next">{t.next.map(([label, say]) => <button key={label} type="button" onClick={() => void ask(say)}>{label}</button>)}</div>}
              </li>)}</ol>}

              {locked && paperId && state === "idle" && <div className="rv-gatebox"><RewardGate kind="revi" paper={paperId} of={locked.of} lang={lang} icon={<ReviMark size={44} />}
                auth={async (): Promise<Record<string, string>> => { const k = (await client.auth.getSession())?.data.session?.access_token; return k ? { authorization: `Bearer ${k}` } : {}; }}
                onOpen={() => { setLocked(null); setQs(null); void load(); }} /></div>}
              {state === "scan" && !talk && <div className="rv-note"><ReviMark size={40} tile={false} />{t.scan}</div>}
              {state === "error" && !talk && <div className="rv-note"><ReviMark size={40} tile={false} />{err || t.retry}<button type="button" className="rv-btn ghost" onClick={paperId ? load : reset}>{t.retry}</button></div>}
              {state === "idle" && qs && !qs.length && !talk && <div className="rv-note"><ReviMark size={40} tile={false} />{t.none}</div>}

              {state === "idle" && qs && qs.length > 0 && view === "key" && <ol className="rv-sheetlist">{qs.map((q, i) => { const s = st[q.key] || {}; const head = i === 0 || qs[i - 1].section !== q.section; const shut = hidden && !peek[q.key]; return (
                <li key={q.key} className="rv-q" data-key={q.key}>
                  {head && q.section && <h3 className="rv-sec">{q.section}</h3>}
                  <div className="rv-qrow">
                    <span className="rv-num">{qn(q)}</span>
                    <div className="rv-qmain">
                      <p className="rv-qt">{qText(q)}</p>
                      {q.options?.length ? <ol className={ownLabels(q.options) ? "rv-opts own" : "rv-opts"} type="a">{q.options.map((o, k) => <li key={k}>{optText(o, k)}</li>)}</ol> : null}
                      <div className="rv-qfoot" hidden={!q.marks && !q.figure}>
                        {q.marks ? <span className="rv-meta">{t.marks(q.marks)}</span> : null}{q.figure && <span className="rv-meta">{t.fig}</span>}
                      </div>
                      {(shut || (paused && !s.a && !s.busy && !s.live && !s.err)) && <div className="rv-acts">
                        <button type="button" onClick={() => { setPeek((p) => ({ ...p, [q.key]: true })); if (!s.a && !s.busy) { setPaused(false); void solve(q); } }}>{t.again}</button>
                        <button type="button" onClick={() => point(q, "mine")}>{t.mine}</button></div>}
                      {s.busy && !shut && <div className="rv-ans"><p className="rv-mdwait" aria-label={t.busy}><i /><i /><i /></p></div>}
                      {s.a && !shut && <div className={`rv-ans${s.live ? " live" : ""}`} aria-live={s.live ? "polite" : undefined}>
                        {s.a.md !== undefined ? <Md text={s.a.md} /> : <>
                          <Md text={s.a.answer || ""} reveal={s.fresh} />
                          {!!s.a.steps?.length && <div className="rv-work"><span className="rv-lbl">{t.how}</span><ol className="rv-steps">{s.a.steps.map((x, k) => <li key={k}><Md text={x} reveal={s.fresh} from={4 + k} /></li>)}</ol></div>}
                          {s.a.tip && <aside className="rv-tip"><b>{t.tip}</b><Md text={s.a.tip.replace(/^\s*(remember|tip|note|याद रखें)\s*[:\-–—]\s*/i, "")} /></aside>}
                        </>}
                        {!s.live && <div className="rv-acts">
                          <button type="button" onClick={() => simply(q)}>{t.simple}</button>
                          <button type="button" onClick={() => point(q, "ask")}>{t.ask2}</button>
                          <button type="button" onClick={() => point(q, "mine")}>{t.check2}</button>
                          <button type="button" className="i" aria-label={s.copied ? t.copied : t.copy} title={t.copy} onClick={() => copy(q, s.a!)}>{s.copied ? Tick : Copy}</button>
                          <button type="button" className="i" aria-label={s.reported ? t.reported : t.report} title={s.reported ? t.reported : t.report} disabled={s.reported} onClick={() => report(q)}>{s.reported ? Tick : Flag}</button>
                        </div>}
                      </div>}
                      {s.err && !s.busy && !s.live && <p className="rv-err">{s.err} <button type="button" className="rv-link" onClick={() => { setPaused(false); void solve(q); }}>{t.retry}</button></p>}
                    </div>
                  </div>
                </li>); })}</ol>}

              </>}
            </div>
            {!showHist && me && state === "idle" && !locked ? <div className="rv-cmp">
              {note && <p className="rv-miss" role="status">{note}</p>}
              {doc && <div className="rv-next"><button type="button" onClick={() => void openDoc(doc)}>{t.everyQ}</button><button type="button" onClick={() => submit(t.explainIt)}>{t.explainIt}</button></div>}
              <form className={`rv-box${rec === "on" ? " rec" : ""}`} onSubmit={send}>
                {focus && <span className="rv-about"><span className="rv-n">Q{qn(focus.q)}</span><b>{focus.mode === "mine" ? t.mine : t.more}</b>
                  <button type="button" aria-label={t.drop} title={t.drop} onClick={() => setFocus(null)}>{X}</button></span>}
                {doc && <span className="rv-file">
                  {doc.thumb ? <img src={doc.thumb} alt="" /> : Doc}<b>{doc.name}</b>
                  <button type="button" aria-label={`${t.del}: ${doc.name}`} title={t.del} onClick={() => setDoc(null)}>{X}</button>
                </span>}
                {!paperId && !up && qs === null && <span className="rv-add">
                  <button type="button" className="rv-plus" aria-label={t.add} title={t.add} aria-haspopup="menu" aria-expanded={add} onClick={() => { if (matchMedia("(pointer: coarse)").matches) setAdd((x) => !x); else fileIn.current?.click(); }}>{Plus}</button>
                  {add && <span className="rv-add-menu" role="menu" aria-label={t.add} onKeyDown={(e) => { if (e.key === "Escape") setAdd(false); }}>
                    <button type="button" role="menuitem" onClick={() => { setAdd(false); fileIn.current?.click(); }}>{Doc}<span><b>{t.pick}</b><small>{t.tips.join(" · ")}</small></span></button>
                    <button type="button" role="menuitem" className="rv-add-cam" onClick={() => { setAdd(false); camIn.current?.click(); }}>{Cam}<span><b>{t.cam}</b></span></button>
                  </span>}
                  <input ref={fileIn} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { void attach(e.target.files); e.target.value = ""; }} />
                  <input ref={camIn} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { void attach(e.target.files); e.target.value = ""; }} />
                </span>}
                <span className="rv-field">
                  <textarea ref={msgIn} rows={1} value={msg} readOnly={!!rec} onChange={(e) => { setMsg(e.target.value); setNote(""); }}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
                    aria-label={qs?.length ? t.paperPh : t.findPh} enterKeyHint="send" />
                  {/* the hint, drawn over the empty box so a long one ends in "…" (a textarea's own placeholder can't) */}
                  {!msg && <span className={`rv-ph${rec === "busy" ? " soft" : ""}`} aria-hidden="true">{rec === "on" ? t.listening : rec === "busy" ? t.hearing : focus ? (focus.mode === "mine" ? t.minePh : t.morePh)(qn(focus.q)) : doc ? t.withFile : qs?.length ? t.paperPh : t.findPh}</span>}
                </span>
                {canMic && <button type="button" className={`rv-mic${rec === "on" ? " on" : ""}`} aria-pressed={rec === "on"} aria-busy={rec === "busy"} disabled={rec === "busy"} aria-label={rec === "on" ? t.micStop : rec === "busy" ? t.hearing : t.mic} title={rec === "on" ? t.micStop : t.mic} onClick={() => void mic()}>{Mic}</button>}
                {chatLive ? <button type="button" className="rv-send" aria-label={t.pause} title={t.pause} onClick={() => chatCtl.current.abort()}>{Stop}</button>
                  : <button type="submit" className="rv-send" aria-label={t.send} disabled={(!msg.trim() && !doc) || rec === "busy"}>{Send}</button>}
              </form>
            </div> : null}
            <footer className="rv-foot">{t.foot}</footer>
          </section>
        </div>, document.body)}
    </>
  );
}
