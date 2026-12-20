"use client";
// Notifications, app-wide: a small card that offers them a few seconds after the app opens (new visitors, not yet on),
// switches them on (the phone's own Allow box, then a real "Notifications are on" that must arrive — lib/push turnOn),
// says plainly what's in the way when something is, and keeps a signed-in phone's subscription current.
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "@/components/Link";
import { toast, toastOff } from "@/components/StatusBox";
import { sfx } from "@/lib/sound";
import { hiddenHow, howToAllow, later, pushOn, pushSupported, shouldAsk, shouldOffer, subscribe, turnOn, type TurnOn } from "@/lib/push";
import { canInstall, countVisit, install, installLater, shouldOfferInstall } from "@/lib/install";
import { client } from "@/lib/authClient";
import "./pushprompt.css";

const T = {
  en: { t: "Turn on notifications?", s: "Know when your paper goes live and new papers arrive.", on: "Turn on", no: "Not now", wait: "Turning on notifications…", done: "Notifications are on",
    blocked: "Notifications are blocked", dismissed: "Notifications aren't on yet", dismissedS: "Tap Turn on and choose Allow.", signin: "Sign in to get notifications", signinS: "They tell you when your paper goes live.", signinB: "Sign in",
    hidden: "Your phone is hiding them", failed: "Couldn't turn them on", failedS: "Check your connection and try again.", again: "Try again",
    rq: "Get notified when we find it?", rqS: "We'll tell you the moment this paper is on Rewind.", rqIn: "Sign in to hear back", rqInS: "We'll tell you when we find this paper.",
    sv: "Tell you when papers like this arrive?", svS: "We'll let you know when new papers for your subjects go live.",
    inst: "Add Rewind to your Home Screen", instS: "Opens like an app and works offline.", instIos: "Tap Share, then Add to Home Screen.", instAdd: "Add", instOk: "Got it" },
  hi: { t: "नोटिफ़िकेशन चालू करें?", s: "आपका पेपर लाइव होने और नए पेपर आने पर पता चलेगा।", on: "चालू करें", no: "अभी नहीं", wait: "नोटिफ़िकेशन चालू हो रहे हैं…", done: "नोटिफ़िकेशन चालू हैं",
    blocked: "नोटिफ़िकेशन बंद हैं", dismissed: "नोटिफ़िकेशन अभी चालू नहीं हुए", dismissedS: "चालू करें दबाएँ और Allow चुनें।", signin: "नोटिफ़िकेशन के लिए साइन इन करें", signinS: "आपका पेपर लाइव होने पर पता चलेगा।", signinB: "साइन इन",
    hidden: "आपका फ़ोन इन्हें छिपा रहा है", failed: "नोटिफ़िकेशन चालू नहीं हो पाए", failedS: "इंटरनेट देखें और फिर कोशिश करें।", again: "फिर कोशिश करें",
    rq: "पेपर मिलने पर बताएँ?", rqS: "जैसे ही ये पेपर Rewind पर आएगा, हम आपको बताएँगे।", rqIn: "जवाब पाने के लिए साइन इन करें", rqInS: "ये पेपर मिलने पर हम आपको बताएँगे।",
    sv: "ऐसे नए पेपर आने पर बताएँ?", svS: "आपके विषयों के नए पेपर आते ही हम आपको बताएँगे।",
    inst: "Rewind को होम स्क्रीन पर जोड़ें", instS: "ऐप की तरह खुलता है, बिना इंटरनेट भी चलता है।", instIos: "Share दबाएँ, फिर Add to Home Screen चुनें।", instAdd: "जोड़ें", instOk: "ठीक है" },
};
const QUIET = /^\/(admin|account|upload\/done)/; // never interrupt sign-in or the admin panel
type View = "" | "ask" | "wait" | "install" | TurnOn;

export default function PushPrompt({ lang }: { lang: string }) {
  const t = lang === "hi" ? T.hi : T.en; const hi = lang === "hi"; const path = usePathname() || "/";
  const [view, setView] = useState<View>("");
  const [why, setWhy] = useState<"" | "request" | "saved">(""); // asked after a request or a save: the card speaks about that
  const token = useCallback(async () => (await client.auth.getSession())?.data.session?.access_token, []);

  // a signed-in phone that allows notifications: keep its address on the server (also covers allowing before signing in)
  useEffect(() => {
    const sb = client; if (!pushSupported()) return;
    const go = async () => { const tk = await token(); if (tk && pushOn()) subscribe(tk).catch(() => {}); };
    go(); const { data } = sb.auth.onAuthStateChange((e) => { if (e === "SIGNED_IN") go(); }); return () => data.subscription.unsubscribe();
  }, [token]);

  // A few seconds into the visit we offer the Home Screen, not notifications: asking to notify someone who has just
  // arrived spends the one ask the browser gives us on the worst moment for it. Notifications are offered where the
  // student has something to hear about — a request, a save, an upload — and on an iPhone they only work once the app
  // is installed, so this card is the way in.
  useEffect(() => { countVisit(); }, []);
  useEffect(() => {
    if (QUIET.test(path) || !shouldOfferInstall()) return;
    const id = setTimeout(() => { if (!document.hidden && shouldOfferInstall()) setView("install"); }, 6000);
    return () => clearTimeout(id);
  }, [path]);
  // installed from that card: now the phone can take notifications, so ask while they are still looking
  useEffect(() => {
    const f = () => { setView(""); setTimeout(() => { if (shouldAsk()) { setWhy(""); setView("ask"); } }, 1500); };
    addEventListener("appinstalled", f); return () => removeEventListener("appinstalled", f);
  }, []);
  // Turn on (here or Menu → Notifications): the phone's Allow box first, straight from the tap, then the arrival check
  const start = useCallback(async () => {
    const r = turnOn(token); setView("wait"); const v = await r;
    if (v === "off") toastOff(); setView(v === "off" ? "" : v);
  }, [token]);
  useEffect(() => { const f = () => { void start(); }; addEventListener("rw-notify", f); return () => removeEventListener("rw-notify", f); }, [start]);
  // just asked for a paper: offer to tell them when it's found (a moment later, after "Request received"); not when
  // they're already on, or have blocked them (the email still reaches them)
  useEffect(() => {
    const f = (e: Event) => {
      if (!pushSupported() || Notification.permission === "denied" || pushOn()) return;
      const w = (e as CustomEvent<"request" | "saved">).detail === "saved" ? "saved" : "request";
      if (w === "saved" && !shouldOffer()) return; // a save happens often: "Not now" keeps it quiet for ten days
      setTimeout(async () => { setWhy(w); setView((await token()) ? "ask" : "signin"); }, 1200);
    };
    addEventListener("rw-offer", f); return () => removeEventListener("rw-offer", f);
  }, [token]);
  // back from the browser's or phone's settings: try again on its own, so they see "Notifications are on" at once
  useEffect(() => {
    if (view !== "blocked" && view !== "hidden") return;
    const again = () => { if (!document.hidden && Notification.permission === "granted") void start(); };
    document.addEventListener("visibilitychange", again);
    let perm: PermissionStatus | null = null; // Chrome also says when the site's permission changes, without leaving the page
    navigator.permissions?.query({ name: "notifications" as PermissionName }).then((p) => { perm = p; p.onchange = again; }).catch(() => {});
    return () => { document.removeEventListener("visibilitychange", again); if (perm) perm.onchange = null; };
  }, [view, start]);
  // "Turning on…" and "Notifications are on" are toasts from the top, like every other message: the first turns into
  // the second in place; anything that needs a choice (blocked, signed out…) takes the toast away and shows its card
  useEffect(() => {
    if (view === "wait") toast({ text: t.wait, kind: "wait", ms: 20000, replace: true });
    else if (view === "on") { sfx("ok"); toast({ text: t.done, kind: "ok", replace: true }); setView(""); }
    else if (view) toastOff();
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!view) return null;
  const close = () => { if (view === "install") installLater(); else later(); setView(""); setWhy(""); };
  const rq = why === "request"; const sv = why === "saved";
  const askTitle = rq ? t.rq : sv ? t.sv : t.t; const askText = rq ? t.rqS : sv ? t.svS : t.s;
  const bell = view === "install"
    ? <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M12 7v7m0 0 3-3m-3 3-3-3" /></svg>
    : <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />{(view === "blocked" || view === "hidden") && <path d="M3 3l18 18" />}</svg>;
  const turnOnBtn = (label: string) => <button type="button" className="pp-on" onClick={() => void start()}>{label}</button>;
  const card: Record<Exclude<View, "" | "off">, { title: string; text?: string; acts?: React.ReactNode }> = {
    ask: { title: askTitle, text: askText, acts: <><button type="button" className="pp-no" onClick={close}>{t.no}</button>{turnOnBtn(t.on)}</> },
    // Android gives us its own one-tap box; an iPhone has none, so it gets the two steps instead
    install: canInstall()
      ? { title: t.inst, text: t.instS, acts: <><button type="button" className="pp-no" onClick={close}>{t.no}</button><button type="button" className="pp-on" onClick={() => { void install(); setView(""); }}>{t.instAdd}</button></> }
      : { title: t.inst, text: `${t.instS} ${t.instIos}`, acts: <button type="button" className="pp-on" onClick={close}>{t.instOk}</button> },
    wait: { title: t.wait },
    on: { title: t.done },
    blocked: { title: t.blocked, text: howToAllow(hi).join(" → "), acts: <button type="button" className="pp-on" onClick={close}>OK</button> },
    dismissed: { title: t.dismissed, text: t.dismissedS, acts: <><button type="button" className="pp-no" onClick={close}>{t.no}</button>{turnOnBtn(t.on)}</> },
    signin: { title: rq ? t.rqIn : t.signin, text: rq ? t.rqInS : t.signinS, acts: <><button type="button" className="pp-no" onClick={close}>{t.no}</button><Link className="pp-on pp-link" href={`/account?mode=signin&next=${encodeURIComponent(path)}`} onClick={() => setView("")}>{t.signinB}</Link></> },
    hidden: { title: t.hidden, text: hiddenHow(hi), acts: <button type="button" className="pp-on" onClick={close}>OK</button> },
    failed: { title: t.failed, text: t.failedS, acts: <><button type="button" className="pp-no" onClick={close}>{t.no}</button>{turnOnBtn(t.again)}</> },
  };
  const c = card[view as keyof typeof card]; if (!c || view === "wait" || view === "on") return null;
  const mid = view === "install"; // the Home Screen offer sits in the middle and holds the screen until they answer
  const dialog = (
    <div className={`pp pp-v-${view}${mid ? " pp-mid" : ""}`} role={mid ? "alertdialog" : "dialog"} aria-modal={mid || undefined} aria-live="polite" aria-label={c.title}>
      <span className="pp-ic">{bell}</span>
      <div className="pp-txt"><b className="pp-t">{c.title}</b>{c.text && <span>{c.text}</span>}</div>
      {c.acts && <div className="pp-acts">{c.acts}</div>}
    </div>
  );
  // the dimmer swallows taps rather than closing: only the card's own buttons answer it
  return mid ? <><div className="pp-scrim" onClick={(e) => e.stopPropagation()} /> {dialog}</> : dialog;
}
