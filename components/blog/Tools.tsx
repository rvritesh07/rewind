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

export default function Tools({ slug, claps, said, data, voice }: { slug: string; claps: number; said: number | null; data: ShareData; voice?: Heard }) {
  const [hear, setHear] = useState(false);
  const [all, setAll] = useState(claps); const [mine, setMine] = useState(0); const [pop, setPop] = useState(0); const t = useRef(0);
  // the bar is on the page twice: a clap on one shows on the other
  useEffect(() => { setMine(kept().n[slug] || 0); const f = (e: Event) => { const [n, a] = (e as CustomEvent<[number, number]>).detail; setMine(n); setAll(a); }; addEventListener("rw-clap", f); return () => removeEventListener("rw-clap", f); }, [slug]);
  const tell = (n: number, a: number) => dispatchEvent(new CustomEvent("rw-clap", { detail: [n, a] }));
  const clap = () => {
    if (mine >= MAX) return setPop((n) => n + 1); const n = mine + 1; tell(n, all + 1); setPop((x) => x + 1);
    const k = kept(); k.n[slug] = n; try { localStorage.setItem(KEY, JSON.stringify(k)); } catch { /* private mode */ }
    clearTimeout(t.current); t.current = window.setTimeout(async () => { const r = await send({ slug, what: "claps", n, who: k.id }); const j = r?.ok ? await r.json().catch(() => null) : null; if (j) tell(n, j.claps); }, 700);
  };
  return (<>
    <div className="bl-tools">
      <button type="button" className={mine ? "on" : ""} onClick={clap} aria-label={`Clap for this article. ${all} claps${mine ? `, ${mine} from you` : ""}`}><Svg d={CLAP} /><span>{all.toLocaleString("en-IN")}</span>{pop > 0 && <i key={pop} aria-hidden="true">+{mine}</i>}</button>
      {said !== null && <a href="#comments" aria-label={`${said} comments`}><Svg d="M4 5h16v11H9l-5 4z" /><span>{said}</span></a>}
      {voice && <button type="button" aria-expanded={hear} onClick={() => setHear(!hear)}><Svg d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z" /><span>Listen</span></button>}
      <span onClickCapture={() => { if (!seen(`rw.s.${slug}`)) void send({ slug, what: "shares" }); }}><ShareButton data={data} label="Share"><Svg d="M12 15V4m0 0L8 8m4-4 4 4M5 13v6h14v-6" /><span>Share</span></ShareButton></span>
    </div>
    {voice && <Player slug={slug} v={voice} open={hear} close={() => setHear(false)} />}
  </>);
}

/** The article read aloud: a recording made ahead (scripts/voice.ts). Nothing is downloaded until it's played. */
export type Heard = { secs: number; title: string; author: string; picture: string };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const SPEEDS = [1, 1.25, 1.5, 0.75];
function Player({ slug, v, open, close }: { slug: string; v: Heard; open: boolean; close: () => void }) {
  const a = useRef<HTMLAudioElement>(null); const [on, setOn] = useState(false); const [at, setAt] = useState(0); const [long, setLong] = useState(v.secs); const [rate, setRate] = useState(0); const [bad, setBad] = useState(false);
  const play = useCallback(() => { setBad(false); a.current?.play().catch((e) => { if ((e as Error).name !== "AbortError") setBad(true); }); }, []);
  useEffect(() => { if (open) play(); else a.current?.pause(); }, [open, play]);
  useEffect(() => { if (on && "mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: v.title, artist: v.author, album: "Rewind", artwork: [{ src: v.picture, sizes: "1200x675", type: "image/jpeg" }] }); }, [on, v]); // the phone's lock screen
  const to = (s: number) => { if (a.current) { a.current.currentTime = s; setAt(s); } };
  return (
    <div className="bl-play" hidden={!open} role="group" aria-label="Listen to this article">
      <audio ref={a} src={`/api/blog/voice?slug=${slug}`} preload="none" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => to(0)} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setLong(e.currentTarget.duration); e.currentTarget.playbackRate = SPEEDS[rate]; }} onError={() => { setOn(false); setBad(true); }} />
      <button type="button" className="go" aria-label={on ? "Pause" : "Play"} onClick={() => (on ? a.current?.pause() : play())}><Svg d={on ? "M9 6v12M15 6v12" : "M8 5.500v13l11-6.500z"} /></button>
      <input type="range" min={0} max={Math.ceil(long)} step={1} value={at} aria-label="Where you are" aria-valuetext={`${clock(at)} of ${clock(long)}`} style={{ "--at": `${(at / long) * 100}%` } as React.CSSProperties} onChange={(e) => to(Number(e.target.value))} />
      <time>{clock(at)} / {clock(long)}</time>
      <button type="button" aria-label={`Speed, now ${SPEEDS[rate]} times`} onClick={() => { const n = (rate + 1) % SPEEDS.length; setRate(n); if (a.current) a.current.playbackRate = SPEEDS[n]; }}>{SPEEDS[rate]}×</button>
      <button type="button" aria-label="Close the player" onClick={close}><Svg d="M6 6l12 12M18 6 6 18" /></button>
      <small role={bad ? "alert" : undefined}>{bad ? "The recording didn't play. Check your connection and try again." : "Read by an AI voice"}</small>
    </div>
  );
}
