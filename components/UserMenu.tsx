"use client";
// Header menu: account (sign in / signed-in details / sign out), saved papers, upload, and preferences
// (language, appearance). Dropdown on laptops, bottom sheet on phones.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/Link";
import { usePathname, useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { startSync } from "@/lib/savedSync";
import { useSaved } from "./ClientBits";
import type { Lang } from "@/lib/i18n";
import { donateOn } from "@/lib/site";
import { pickedLook, setLook, type LookPick } from "@/lib/theme";
import { openNotify, pushOn, pushSupported, turnOff } from "@/lib/push";
import ShareButton from "./ShareButton";
import { useSheetDrag } from "./sheetDrag";
import { SITE_SHARE } from "@/lib/share";
import { usePlus } from "@/lib/plusClient";
import PlusCheer from "./PlusCheer";
import { InfoLink, siteInfo, siteNote } from "./SiteInfo";


const T = {
  en: { menu: "Menu", close: "Close menu", hi: "Hi there", guest: "Sign in to keep your saved papers on every device.", signin: "Sign in", create: "Create account", account: "My account", saved: "Saved papers", upload: "Upload a paper", browse: "Browse all papers", share: "Share Rewind with friends", install: "Install the Rewind app", instSub: "One tap from your home screen. Saved papers open offline.", instBtn: "Install", iosHint: "On iPhone: tap the Share button at the bottom of Safari, then “Add to Home Screen”.", otherHint: "Open your browser menu (⋮ at the top right) and tap “Install app” or “Add to Home screen”.", lb: "Leaderboard", lbNew: "New", support: "Support Rewind", prefs: "Preferences", language: "Language", look: "Look", lookName: { auto: "Auto", day: "Day", sunset: "Dusk", night: "Night" }, notif: "Notifications", nOn: "On", nOff: "Off", lookTip: { auto: "Day sky by day, evening sky after 5 pm.", day: "Always the bright day sky and light pages.", sunset: "Always the evening sky and light pages.", night: "Always the night sky and dark pages — easy on the eyes." }, out: "Sign out", synced: "Synced" },
  hi: { menu: "मेन्यू", close: "मेन्यू बंद करें", hi: "नमस्ते", guest: "साइन इन करें, ताकि सेव पेपर हर डिवाइस पर मिलें।", signin: "साइन इन", create: "अकाउंट बनाएँ", account: "मेरा अकाउंट", saved: "सेव किए पेपर", upload: "पेपर अपलोड करें", browse: "सभी पेपर देखें", share: "दोस्तों के साथ शेयर करें", install: "Rewind ऐप इंस्टॉल करें", instSub: "होम स्क्रीन से एक टैप में खुलेगा। सेव पेपर बिना इंटरनेट भी खुलेंगे।", instBtn: "इंस्टॉल", iosHint: "iPhone पर: Safari में नीचे Share बटन दबाएँ, फिर “Add to Home Screen”।", otherHint: "ब्राउज़र मेन्यू (ऊपर दाईं ओर ⋮) खोलें और “Install app” या “Add to Home screen” दबाएँ।", lb: "लीडरबोर्ड", lbNew: "नया", support: "Rewind को सपोर्ट करें", prefs: "सेटिंग्स", language: "भाषा", look: "लुक", lookName: { auto: "ऑटो", day: "दिन", sunset: "शाम", night: "रात" }, notif: "नोटिफ़िकेशन", nOn: "चालू", nOff: "बंद", lookTip: { auto: "दिन में दिन का आसमान, शाम 5 बजे के बाद शाम का।", day: "हमेशा दिन का आसमान और लाइट पेज।", sunset: "हमेशा शाम का आसमान और लाइट पेज।", night: "हमेशा रात का आसमान और डार्क पेज — आँखों के लिए आरामदायक।" }, out: "साइन आउट", synced: "सिंक" },
};

const I = {
  menu: <path d="M4 7h16M4 12h16M4 17h10" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  book: <path d="M6 3h12v18l-6-4-6 4z" />,
  up: <path d="M12 16V4m0 0-5 5m5-5 5 5M5 20h14" />,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></>,
  out: <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M15 7l5 5-5 5M20 12H9" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  auto: <><circle cx="12" cy="12" r="9" /><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor" stroke="none" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" /></>,
  chev: <path d="m9 6 6 6-6 6" />,
  dl: <><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M12 7v7m0 0-3-3m3 3 3-3M10 18h4" /></>,
};
const Ic = ({ d }: { d: React.JSX.Element }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;

export default function UserMenu({ lang, me }: { lang: Lang; me?: { a?: string; i?: string } | null }) {
  const t = T[lang]; const router = useRouter(); const path = usePathname(); const { ids } = useSaved();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  // the moon switch shows what is on screen now and flips it; "Auto" goes back to the phone + clock
  const [look, setLookS] = useState<LookPick>(null);
  useEffect(() => { setLookS(pickedLook()); }, [open]);
  const chooseLook = (x: LookPick) => { setLookS(x); setLook(x); };
  // notifications for this phone: on/off (switching on runs the app-wide flow — the phone's Allow box, or how to allow)
  const [notif, setNotif] = useState<boolean | null>(null);
  useEffect(() => { setNotif(pushSupported() ? pushOn() : null); }, [open]);
  const chooseNotif = (on: boolean) => { if (on) { setOpen(false); openNotify(); } else { setNotif(false); void turnOff(); } };
  const [pos, setPos] = useState<{ top: number; right: number }>({ top: 64, right: 16 });
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [canInstall, setCanInstall] = useState(false); const [ios, setIos] = useState(false); const [installed, setInstalled] = useState(true); const [tip, setTip] = useState<"" | "ios" | "other">("");
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone); setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)); setCanInstall(Boolean(window.__rwInstall));
    const f = () => setCanInstall(true); const g = () => { setInstalled(true); setCanInstall(false); };
    window.addEventListener("rw-installable", f); window.addEventListener("appinstalled", g);
    return () => { window.removeEventListener("rw-installable", f); window.removeEventListener("appinstalled", g); };
  }, []);
  const install = async () => {
    const ev = window.__rwInstall;
    if (ev?.prompt) { await ev.prompt(); window.__rwInstall = undefined; setCanInstall(false); return; }
    setTip((x) => (x ? "" : ios ? "ios" : "other"));
  };
  const btn = useRef<HTMLButtonElement>(null); const panel = useRef<HTMLDivElement>(null); const scrim = useRef<HTMLDivElement>(null);
  // phones: a bottom sheet, pulled down to close

  useEffect(() => {
    const sb = supabase(); if (!sb) { setUser(null); return; } startSync();
    sb.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => { // the panel lives on <body> (the sticky header would trap a fixed panel), so place it under the button
    if (!open) return;
    const place = () => { const r = btn.current?.getBoundingClientRect(); if (r) setPos({ top: Math.round(r.bottom + 10), right: Math.max(8, Math.round(window.innerWidth - r.right)) }); };
    place(); window.addEventListener("resize", place); window.addEventListener("scroll", place, { passive: true });
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place); };
  }, [open]);
  const { close: glide } = useSheetDrag(panel, panel, () => setOpen(false), open, () => scrim.current);
  useEffect(() => { setOpen(false); }, [path]);
  // other screens can open this menu (the account page's "Settings & more" row)
  useEffect(() => { const o = () => setOpen(true); addEventListener("rw:menu", o); return () => removeEventListener("rw:menu", o); }, []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const down = (e: MouseEvent) => { const n = e.target as Element; if (!panel.current?.contains(n) && !n.closest?.(".um-trig")) setOpen(false); };
    document.addEventListener("keydown", key); document.addEventListener("mousedown", down);
    // the page behind is not locked by changing its overflow (that made it jump up and down); the scrim and the panel
    // keep scrolling to themselves (touch-action / overscroll-behavior in quiet.css)
    setTimeout(() => panel.current?.querySelector<HTMLElement>("a,button")?.focus({ preventScroll: true }), 30);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("mousedown", down); };
  }, [open]);

  const setLang = (l: Lang) => { if (l === lang) return; document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`; router.refresh(); };
  const signOut = async () => { await supabase()?.auth.signOut(); setOpen(false); };
  const name = (user?.user_metadata?.full_name as string | undefined) || user?.email?.split("@")[0] || "";
  const initial = (name || "?").trim()[0]?.toUpperCase() || "?";
  const avatar = user?.user_metadata?.avatar_url as string | undefined;
  // remember the picture for the next first paint (see lastMe in Header); forget it on sign-out
  useEffect(() => {
    if (user === undefined) return;
    document.cookie = user ? `rw_me=${encodeURIComponent(JSON.stringify({ a: avatar || "", i: initial }))}; path=/; max-age=31536000; samesite=lax` : "rw_me=; path=/; max-age=0; samesite=lax";
  }, [user, avatar, initial]);
  const plus = usePlus();
  const shown = user === undefined && me ? { signed: true, a: me.a, i: me.i || "" } : { signed: !!user, a: avatar, i: initial };

  const av = <span className="um-av" aria-hidden="true">{shown.signed ? (shown.a ? <img src={shown.a} alt="" referrerPolicy="no-referrer" /> : shown.i) : user === undefined ? null : <Ic d={I.user} />}</span>;
  return (
    <div className="um">
      {/* computers: one pill (menu + picture). Phones: a round menu button on the left and a round picture on the right
          (quiet.css places them); all three open the same menu */}
      <button ref={btn} type="button" className={`um-btn um-trig${shown.signed ? " in" : ""}${plus ? " plus" : ""}`} aria-haspopup="dialog" aria-expanded={open} aria-label={open ? t.close : t.menu} onClick={() => setOpen((o) => !o)}>
        <Ic d={I.menu} />
        {plus && <span className="plus-chip">Plus</span>}
        {av}
      </button>
      <button type="button" className="circ um-trig um-left" aria-haspopup="dialog" aria-expanded={open} aria-label={open ? t.close : t.menu} onClick={() => setOpen((o) => !o)}><Ic d={I.menu} /></button>
      <Link href="/account" className={`circ um-pic${shown.signed ? " in" : ""}${plus ? " plus" : ""}`} aria-label={plus ? `${t.account} · Plus` : t.account}>{av}</Link>
      {ready && plus && createPortal(<PlusCheer />, document.body)}
      {ready && createPortal(<>
      {open && <div ref={scrim} className="um-scrim" aria-hidden="true" onClick={glide} />}
      <div ref={panel} className={`um-panel${open ? " open" : ""}`} role="dialog" aria-modal="false" aria-label={t.menu} hidden={!open} style={{ top: pos.top, right: pos.right }}>
        <span className="um-grip" aria-hidden="true" />
        <div className="um-head">
          {user ? (
            <Link href="/account" className="um-me">
              <span className="um-av lg">{avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> : initial}</span>
              <span className="um-who"><b>{name}{plus && <span className="plus-chip">Plus</span>}</b><small>{user.email}</small></span>
            </Link>
          ) : (
            <div className="um-guest">
              <span className="um-av lg ghost"><Ic d={I.user} /></span>
              <div><b>{t.hi}</b><p>{t.guest}</p></div>
              <Link href={`/account?mode=signin${path && path !== "/" && !path.startsWith("/account") ? `&next=${encodeURIComponent(path)}` : ""}`} className="um-signin">{t.signin}</Link>
              <Link href={`/account?mode=signup${path && path !== "/" && !path.startsWith("/account") ? `&next=${encodeURIComponent(path)}` : ""}`} className="um-create">{t.create}</Link>
            </div>
          )}
          <div className="um-tools">
            <button type="button" className="um-x" aria-label={t.close} onClick={glide}><Ic d={I.x} /></button>
          </div>
        </div>


        <nav className="um-list" aria-label={t.menu}>
          {user && <Link href="/account"><Ic d={I.user} /><span>{t.account}</span><i><Ic d={I.chev} /></i></Link>}
          <Link href="/saved" className="um-dup"><Ic d={I.book} /><span>{t.saved}</span>{ids.length > 0 && <em>{ids.length}</em>}<i><Ic d={I.chev} /></i></Link>
          <Link href="/upload" className="um-dup"><Ic d={I.up} /><span>{t.upload}</span><i><Ic d={I.chev} /></i></Link>
          <Link href="/leaderboard" className="um-lb"><Ic d={I.trophy} /><span>{t.lb}</span><i><Ic d={I.chev} /></i></Link>
          <ShareButton data={SITE_SHARE} hi={lang === "hi"} className="um-share"><Ic d={I.share} /><span>{t.share}</span><i><Ic d={I.chev} /></i></ShareButton>
          {donateOn() && <Link href="/support" className="um-heart"><Ic d={I.heart} /><span>{t.support}</span><i><Ic d={I.chev} /></i></Link>}
        </nav>

        <div className="um-prefs">
          <span className="um-lbl">{t.prefs}</span>
          {notif !== null && <div className="um-row"><span>{t.notif}</span>
            <div className="um-seg" role="group" aria-label={t.notif}>
              <button type="button" aria-pressed={notif} onClick={() => chooseNotif(true)}>{t.nOn}</button>
              <button type="button" aria-pressed={!notif} onClick={() => chooseNotif(false)}>{t.nOff}</button>
            </div></div>}
          <div className="um-row"><span>{t.language}</span>
            <div className="um-seg" role="group" aria-label={t.language}>
              <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
              <button type="button" aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>हिंदी</button>
            </div></div>
          <div className="um-row um-look-row"><span>{t.look}</span>
            <div className="um-seg um-look" role="group" aria-label={t.look}>
              {([null, "day", "sunset", "night"] as LookPick[]).map((x) => <button key={x || "auto"} type="button" aria-pressed={look === x} onClick={() => chooseLook(x)} title={t.lookTip[x || "auto"]}>
                <i className={`lk lk-${x || "auto"}`} aria-hidden="true" />{t.lookName[x || "auto"]}</button>)}
            </div></div>
        </div>

        {!installed && <div className="um-app sm">
          <img src="/icons/icon-192.png" alt="" width="44" height="44" />
          <div><b>{t.install}</b><small>{t.instSub}</small></div>
          <button type="button" className="um-app-btn" onClick={install} aria-expanded={tip ? true : undefined}>{t.instBtn}</button>
          {tip && <p className="um-tip">{tip === "ios" ? t.iosHint : t.otherHint}</p>}
        </div>}
        {user && <button type="button" className="um-out" onClick={signOut}>{t.out}<Ic d={I.out} /></button>}
        {/* phones: the footer's About / Contact / Privacy / Terms / Removal requests live here instead */}
        <div className="um-info"><nav aria-label={lang === "hi" ? "साइट जानकारी" : "About the site"}>{siteInfo(lang).map((l) => <InfoLink key={l.href} {...l} onClick={() => setOpen(false)} />)}</nav><p>{siteNote(lang)}</p></div>
      </div></>, document.body)}
    </div>
  );
}
