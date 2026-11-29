"use client";
// Notifications, app-wide: a small card that offers them a few seconds after the app opens (new visitors, not yet on),
// the "how to allow" steps when the phone has blocked them, and keeping a signed-in phone's subscription current.
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { howToAllow, later, pushOn, pushSupported, shouldOffer, subscribe, turnOn } from "@/lib/push";
import { supabase } from "@/lib/supabase";
import "./pushprompt.css";

const T = {
  en: { t: "Turn on notifications?", s: "Know when your paper goes live and new papers arrive.", on: "Turn on", no: "Not now", bt: "Notifications are blocked", done: "Notifications are on" },
  hi: { t: "नोटिफ़िकेशन चालू करें?", s: "आपका पेपर लाइव होने और नए पेपर आने पर पता चलेगा।", on: "चालू करें", no: "अभी नहीं", bt: "नोटिफ़िकेशन बंद हैं", done: "नोटिफ़िकेशन चालू हैं" },
};
const QUIET = /^\/(admin|account|upload\/done)/; // never interrupt sign-in or the admin panel

export default function PushPrompt({ lang }: { lang: string }) {
  const t = lang === "hi" ? T.hi : T.en; const path = usePathname() || "/";
  const [view, setView] = useState<"" | "ask" | "blocked" | "done">("");
  const token = useCallback(async () => (await supabase()?.auth.getSession())?.data.session?.access_token, []);

  // a signed-in phone that allows notifications: keep its address on the server (also covers allowing before signing in)
  useEffect(() => {
    const sb = supabase(); if (!sb || !pushSupported()) return;
    const go = async () => { const tk = await token(); if (tk && pushOn()) subscribe(tk).catch(() => {}); };
    go(); const { data } = sb.auth.onAuthStateChange((e) => { if (e === "SIGNED_IN") go(); }); return () => data.subscription.unsubscribe();
  }, [token]);

  // the offer, a few seconds into the visit
  useEffect(() => {
    if (QUIET.test(path) || !shouldOffer()) return;
    const id = setTimeout(() => { if (!document.hidden && shouldOffer()) setView("ask"); }, 6000);
    return () => clearTimeout(id);
  }, [path]);
  // Menu → Notifications asks for the same flow
  // the phone's Allow box first, straight from the tap (lib/push turnOn)
  const start = useCallback(async () => { const r = await turnOn(token); setView(r === "on" ? "done" : r === "blocked" ? "blocked" : ""); }, [token]);
  useEffect(() => { const f = () => { void start(); }; addEventListener("rw-notify", f); return () => removeEventListener("rw-notify", f); }, [start]);
  // back from the phone's settings: check again on its own
  useEffect(() => {
    if (view !== "blocked") return;
    const f = () => { if (!document.hidden && Notification.permission === "granted") void start(); };
    document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f);
  }, [view, start]);
  useEffect(() => { if (view !== "done") return; const id = setTimeout(() => setView(""), 2200); return () => clearTimeout(id); }, [view]);

  if (!view) return null;
  const bell = <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />{view === "blocked" && <path d="M3 3l18 18" />}</svg>;
  return (
    <div className={`pp pp-${view}`} role={view === "done" ? "status" : "dialog"} aria-live="polite" aria-label={view === "blocked" ? t.bt : t.t}>
      <span className="pp-ic">{view === "done" ? <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> : bell}</span>
      {view === "done" ? <b className="pp-t">{t.done}</b> : view === "ask" ? <>
        <div className="pp-txt"><b className="pp-t">{t.t}</b><span>{t.s}</span></div>
        <div className="pp-acts"><button type="button" className="pp-no" onClick={() => { later(); setView(""); }}>{t.no}</button><button type="button" className="pp-on" onClick={() => void start()}>{t.on}</button></div>
      </> : <>
        {/* the browser has blocked Rewind: no website can show the Allow box again, so one line on where to allow it;
            coming back with it allowed turns them on by itself (the visibilitychange check above) */}
        <div className="pp-txt"><b className="pp-t">{t.bt}</b><span>{howToAllow(lang === "hi").join(" → ")}</span></div>
        <div className="pp-acts"><button type="button" className="pp-on" onClick={() => { later(); setView(""); }}>OK</button></div>
      </>}
    </div>
  );
}
