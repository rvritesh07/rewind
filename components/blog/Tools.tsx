"use client";
// What a reader can do with an article: clap (up to 50), go to the comments, listen, share. Also counts, without
// anything about the reader: opened, stayed 30 seconds, shared.
import { useCallback, useEffect, useRef, useState } from "react";
import ShareButton from "@/components/ShareButton";
import type { ShareData } from "@/lib/share";
import { authHeader } from "../feedbackSend";

const MAX = 50; const KEY = "rw.claps";
const send = async (body: object) => fetch("/api/blog/count", { method: "POST", keepalive: true, headers: { "content-type": "application/json", ...(await authHeader()) }, body: JSON.stringify(body) }).catch(() => null);
const kept = (): { id: string; n: Record<string, number> } => { try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); if (v?.id) return v; } catch { /* private mode */ } return { id: crypto.randomUUID(), n: {} }; };
const Svg = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const CLAP = "M8.500 12.500 5.800 9.800a1.300 1.300 0 0 1 1.900-1.900l4 4M10 10.200 6.900 7a1.300 1.300 0 0 1 1.900-1.900l4.600 4.700M12 8.300 9.900 6.100A1.300 1.300 0 0 1 11.800 4.300l5.200 5.300-.5-2.600a1.300 1.300 0 0 1 2.500-.5l1.100 5a6.500 6.500 0 0 1-1.800 6l-.6.600a6 6 0 0 1-8.500 0l-4.700-4.700a1.300 1.300 0 0 1 1.900-1.900M14.500 1.500v1.500M18 2.500l-.8 1.300M11 2l.6 1.300";

const seen = (k: string) => { try { if (sessionStorage.getItem(k)) return true; sessionStorage.setItem(k, "1"); } catch { /* private mode */ } return false; }; // each once a visit

/** Counts the visit; once on the page. */
export function Counted({ slug }: { slug: string }) {
  useEffect(() => {
    if (!seen(`rw.v.${slug}`)) void send({ slug, what: "views" });
    let left = 30; const t = setInterval(() => { if (document.visibilityState === "visible" && --left <= 0) { clearInterval(t); if (!seen(`rw.r.${slug}`)) void send({ slug, what: "reads" }); } }, 1000);
    return () => clearInterval(t);
  }, [slug]);
  return null;
}

export default function Tools({ slug, claps, said, data }: { slug: string; claps: number; said: number | null; data: ShareData }) {
  const [all, setAll] = useState(claps); const [mine, setMine] = useState(0); const [pop, setPop] = useState(0); const t = useRef(0);
  // the bar is on the page twice: a clap on one shows on the other
  useEffect(() => { setMine(kept().n[slug] || 0); const f = (e: Event) => { const [n, a] = (e as CustomEvent<[number, number]>).detail; setMine(n); setAll(a); }; addEventListener("rw-clap", f); return () => removeEventListener("rw-clap", f); }, [slug]);
  const tell = (n: number, a: number) => dispatchEvent(new CustomEvent("rw-clap", { detail: [n, a] }));
  const clap = () => {
    if (mine >= MAX) return setPop((n) => n + 1); const n = mine + 1; tell(n, all + 1); setPop((x) => x + 1);
    const k = kept(); k.n[slug] = n; try { localStorage.setItem(KEY, JSON.stringify(k)); } catch { /* private mode */ }
    clearTimeout(t.current); t.current = window.setTimeout(async () => { const r = await send({ slug, what: "claps", n, who: k.id }); const j = r?.ok ? await r.json().catch(() => null) : null; if (j) tell(n, j.claps); }, 700);
  };
  return (
    <div className="bl-tools">
      <button type="button" className={mine ? "on" : ""} onClick={clap} aria-label={`Clap for this article. ${all} claps${mine ? `, ${mine} from you` : ""}`}><Svg d={CLAP} /><span>{all.toLocaleString("en-IN")}</span>{pop > 0 && <i key={pop} aria-hidden="true">+{mine}</i>}</button>
      {said !== null && <a href="#comments" aria-label={`${said} comments`}><Svg d="M4 5h16v11H9l-5 4z" /><span>{said}</span></a>}
      <Listen />
      <span onClickCapture={() => { if (!seen(`rw.s.${slug}`)) void send({ slug, what: "shares" }); }}><ShareButton data={data} label="Share"><Svg d="M12 15V4m0 0L8 8m4-4 4 4M5 13v6h14v-6" /><span>Share</span></ShareButton></span>
    </div>
  );
}

/** Reads the article aloud with the voice the phone or laptop already has. */
function Listen() {
  const [on, setOn] = useState<"" | "play" | "pause">(""); const [can, setCan] = useState(false); const id = useRef(0);
  const stop = useCallback(() => { id.current++; speechSynthesis.cancel(); setOn(""); }, []);
  useEffect(() => { if (!("speechSynthesis" in window)) return; setCan(true); return () => { id.current++; speechSynthesis.cancel(); }; }, []);
  if (!can) return null;
  const play = () => {
    const parts = [...document.querySelectorAll<HTMLElement>(".bl-art h1, .bl-text > :is(h2, h3, p, blockquote), .bl-text li")].flatMap((e) => (e.innerText.match(/[^.!?।]+[.!?।]*\s*/g) || [])).map((s) => s.trim()).filter(Boolean); // a sentence at a time: Chrome goes quiet in long ones
    const run = ++id.current; speechSynthesis.cancel(); setOn("play"); const voice = speechSynthesis.getVoices().find((v) => /en[-_]IN/i.test(v.lang));
    const next = (k: number) => { if (run !== id.current) return; if (k >= parts.length) return setOn(""); const u = new SpeechSynthesisUtterance(parts[k]); u.lang = /[\u0900-\u097F]/.test(parts[k]) ? "hi-IN" : "en-IN"; if (voice && u.lang === "en-IN") u.voice = voice; u.onend = () => next(k + 1); u.onerror = () => { if (run === id.current) setOn(""); }; speechSynthesis.speak(u); };
    next(0);
  };
  return <>
    <button type="button" onClick={() => { if (!on) play(); else if (on === "play") { speechSynthesis.pause(); setOn("pause"); } else { speechSynthesis.resume(); setOn("play"); } }}><Svg d={on === "play" ? "M9 6v12M15 6v12" : "M8 5.500v13l11-6.500z"} /><span>{on === "play" ? "Pause" : on ? "Carry on" : "Listen"}</span></button>
    {on && <button type="button" onClick={stop}><Svg d="M7 7h10v10H7z" /><span>Stop</span></button>}</>;
}
