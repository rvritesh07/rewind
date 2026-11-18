"use client";
// Header menu: account (sign in / signed-in details / sign out), saved papers, upload, and preferences
// (language, appearance). Dropdown on laptops, bottom sheet on phones.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { startSync } from "@/lib/savedSync";
import { useSaved } from "./ClientBits";
import type { Lang } from "@/lib/i18n";
import { donateOn } from "@/lib/site";
import { photoOf, removePhoto, setPhoto } from "@/lib/avatar";
import { autoDark, isDark, picked, pickedSky, setPick, setSkyPick, type Pick, type SkyPick } from "@/lib/theme";


const T = {
  en: { menu: "Menu", close: "Close menu", hi: "Hi there", guest: "Sign in to keep your saved papers on every device.", signin: "Sign in", create: "New here? Create a free account", account: "My account", saved: "Saved papers", upload: "Upload a paper", browse: "Browse all papers", share: "Share Rewind with friends", install: "Install the Rewind app", instSub: "One tap from your home screen. Saved papers open offline.", instBtn: "Install", iosHint: "On iPhone: tap the Share button at the bottom of Safari, then “Add to Home Screen”.", otherHint: "Open your browser menu (⋮ at the top right) and tap “Install app” or “Add to Home screen”.", lb: "Leaderboard", lbNew: "New", support: "Support Rewind", prefs: "Preferences", language: "Language", darkSw: "Dark theme", darkOn: "Dark look — tap for the light look", darkOff: "Light look — tap for the dark look", photo: "Profile photo", photoAdd: "Add a photo", photoChange: "Change photo", photoRemove: "Remove photo", out: "Sign out", synced: "Synced" },
  hi: { menu: "मेन्यू", close: "मेन्यू बंद करें", hi: "नमस्ते", guest: "साइन इन करें, ताकि सेव पेपर हर डिवाइस पर मिलें।", signin: "साइन इन", create: "नए हैं? मुफ़्त अकाउंट बनाएँ", account: "मेरा अकाउंट", saved: "सेव किए पेपर", upload: "पेपर अपलोड करें", browse: "सभी पेपर देखें", share: "दोस्तों के साथ शेयर करें", install: "Rewind ऐप इंस्टॉल करें", instSub: "होम स्क्रीन से एक टैप में खुलेगा। सेव पेपर बिना इंटरनेट भी खुलेंगे।", instBtn: "इंस्टॉल", iosHint: "iPhone पर: Safari में नीचे Share बटन दबाएँ, फिर “Add to Home Screen”।", otherHint: "ब्राउज़र मेन्यू (ऊपर दाईं ओर ⋮) खोलें और “Install app” या “Add to Home screen” दबाएँ।", lb: "लीडरबोर्ड", lbNew: "नया", support: "Rewind को सपोर्ट करें", prefs: "सेटिंग्स", language: "भाषा", darkSw: "डार्क थीम", darkOn: "डार्क लुक — लाइट के लिए टैप करें", darkOff: "लाइट लुक — डार्क के लिए टैप करें", photo: "प्रोफ़ाइल फ़ोटो", photoAdd: "फ़ोटो लगाएँ", photoChange: "फ़ोटो बदलें", photoRemove: "फ़ोटो हटाएँ", out: "साइन आउट", synced: "सिंक" },
};

const I = {
  menu: <path d="M4 7h16M4 12h16M4 17h10" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  book: <path d="M6 3h12v18l-6-4-6 4z" />,
  up: <path d="M12 16V4m0 0-5 5m5-5 5 5M5 20h14" />,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></>,
  out: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  auto: <><circle cx="12" cy="12" r="9" /><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor" stroke="none" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" /></>,
  chev: <path d="m9 6 6 6-6 6" />,
  dl: <><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M12 7v7m0 0-3-3m3 3 3-3M10 18h4" /></>,
};
const Ic = ({ d }: { d: JSX.Element }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;

export default function UserMenu({ lang, shareUrl }: { lang: Lang; shareUrl: string }) {
  const t = T[lang]; const router = useRouter(); const path = usePathname(); const { ids } = useSaved();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  // the moon switch shows what is on screen now and flips it; "Auto" goes back to the phone + clock
  const [dark, setDark] = useState(false); const [pick, setPickS] = useState<Pick>(null);
  const [sky, setSky] = useState<SkyPick>(null);
  useEffect(() => { setDark(isDark()); setPickS(picked()); setSky(pickedSky()); }, [open]);
  const chooseSky = (x: SkyPick) => { setSky(x); setSkyPick(x); };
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
  const btn = useRef<HTMLButtonElement>(null); const panel = useRef<HTMLDivElement>(null);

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
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const down = (e: MouseEvent) => { const n = e.target as Node; if (!panel.current?.contains(n) && !btn.current?.contains(n)) setOpen(false); };
    document.addEventListener("keydown", key); document.addEventListener("mousedown", down);
    const small = window.matchMedia("(max-width: 640px)").matches; if (small) document.body.style.overflow = "hidden";
    setTimeout(() => panel.current?.querySelector<HTMLElement>("a,button")?.focus(), 30);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("mousedown", down); document.body.style.overflow = ""; };
  }, [open]);

  const setLang = (l: Lang) => { if (l === lang) return; document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`; router.refresh(); };
  // flipping back to what the automatic rules would show anyway quietly returns to automatic
  const flipDark = () => { const want = !dark; const p: Pick = want === autoDark() ? null : want ? "dark" : "light"; setPick(p); setPickS(p); setDark(isDark()); };
  // profile photo (tap the picture in the menu)
  const file = useRef<HTMLInputElement>(null); const [photoBox, setPhotoBox] = useState(false); const [photoBusy, setPhotoBusy] = useState(""); const [photoErr, setPhotoErr] = useState("");
  const onPhoto = async (f?: File) => {
    const sb = supabase(); if (!f || !sb || !user) return; setPhotoBox(false); setPhotoErr(""); setPhotoBusy("up");
    try { setUser(await setPhoto(sb, user, f)); } catch (e) { setPhotoErr((e as Error).message); } finally { setPhotoBusy(""); if (file.current) file.current.value = ""; }
  };
  const dropPhoto = async () => {
    const sb = supabase(); if (!sb || !user) return; setPhotoBox(false); setPhotoErr(""); setPhotoBusy("rm");
    try { setUser(await removePhoto(sb, user)); } catch (e) { setPhotoErr((e as Error).message); } finally { setPhotoBusy(""); }
  };
  useEffect(() => { if (!open) { setPhotoBox(false); setPhotoErr(""); } }, [open]);
  const signOut = async () => { await supabase()?.auth.signOut(); setOpen(false); };
  const name = (user?.user_metadata?.full_name as string | undefined) || user?.email?.split("@")[0] || "";
  const initial = (name || "?").trim()[0]?.toUpperCase() || "?";
  const avatar = photoOf(user); const ownPhoto = Boolean(user?.user_metadata?.photo_url);

  return (
    <div className="um">
      <button ref={btn} type="button" className={`um-btn${user ? " in" : ""}`} aria-haspopup="dialog" aria-expanded={open} aria-label={open ? t.close : t.menu} onClick={() => setOpen((o) => !o)}>
        <Ic d={I.menu} />
        <span className="um-av" aria-hidden="true">{user ? (avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> : initial) : <Ic d={I.user} />}</span>
      </button>
      {ready && createPortal(<>
      {open && <div className="um-scrim" aria-hidden="true" onClick={() => setOpen(false)} />}
      <div ref={panel} className={`um-panel${open ? " open" : ""}`} role="dialog" aria-modal="false" aria-label={t.menu} hidden={!open} style={{ top: pos.top, right: pos.right }}>
        <span className="um-grip" aria-hidden="true" />
        <div className="um-head">
          {user ? (<>
            <div className="um-me">
              <button type="button" className={`um-av lg um-pic${photoBusy ? " busy" : ""}`} onClick={() => setPhotoBox((x) => !x)} aria-expanded={photoBox} aria-label={t.photo}>
                {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> : initial}
                <i className="um-cam" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg></i>
                {photoBusy && <span className="rw-spin" />}
              </button>
              <Link href="/account" className="um-who"><b>{name}</b><small>{user.email}</small></Link>
              {photoBox && <div className="um-photo" role="menu">
                <button type="button" role="menuitem" onClick={() => file.current?.click()}>{ownPhoto || avatar ? t.photoChange : t.photoAdd}</button>
                {ownPhoto && <button type="button" role="menuitem" className="rm" onClick={dropPhoto}>{t.photoRemove}</button>}
              </div>}
              <input ref={file} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
            </div>
            {photoErr && <p className="um-perr" role="alert">{photoErr}</p>}
          </>) : (
            <div className="um-guest">
              <span className="um-av lg ghost"><Ic d={I.user} /></span>
              <div><b>{t.hi}</b><p>{t.guest}</p></div>
              <Link href="/account?mode=signin" className="um-signin">{t.signin}</Link>
              <Link href="/account?mode=signup" className="um-create">{t.create} →</Link>
            </div>
          )}
          <div className="um-tools">
            <button type="button" className={`um-dark${dark ? " on" : ""}`} role="switch" aria-checked={dark} onClick={flipDark}
              aria-label={t.darkSw} title={dark ? t.darkOn : t.darkOff}><Ic d={I.moon} /></button>
            <button type="button" className="um-x" aria-label={t.close} onClick={() => setOpen(false)}><Ic d={I.x} /></button>
          </div>
        </div>


        <nav className="um-list" aria-label={t.menu}>
          {user && <Link href="/account"><Ic d={I.user} /><span>{t.account}</span><i><Ic d={I.chev} /></i></Link>}
          <Link href="/saved" className="um-dup"><Ic d={I.book} /><span>{t.saved}</span>{ids.length > 0 && <em>{ids.length}</em>}<i><Ic d={I.chev} /></i></Link>
          <Link href="/upload" className="um-dup"><Ic d={I.up} /><span>{t.upload}</span><i><Ic d={I.chev} /></i></Link>
          <Link href="/leaderboard" className="um-lb"><Ic d={I.trophy} /><span>{t.lb}</span><i><Ic d={I.chev} /></i></Link>
          <a href={shareUrl} target="_blank" rel="noopener"><Ic d={I.share} /><span>{t.share}</span><i><Ic d={I.chev} /></i></a>
          {donateOn() && <Link href="/support" className="um-heart"><Ic d={I.heart} /><span>{t.support}</span><i><Ic d={I.chev} /></i></Link>}
        </nav>

        <div className="um-prefs">
          <span className="um-lbl">{t.prefs}</span>
          <div className="um-row"><span>{t.language}</span>
            <div className="um-seg" role="group" aria-label={t.language}>
              <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
              <button type="button" aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>हिंदी</button>
            </div></div>
          <div className="um-row"><span>{lang === "hi" ? "आसमान" : "Sky"}</span>
            <div className="um-seg um-sky" role="group" aria-label={lang === "hi" ? "आसमान" : "Sky"}>
              {([null, "day", "sunset", "night"] as SkyPick[]).map((x) => <button key={x || "auto"} type="button" aria-pressed={sky === x} onClick={() => chooseSky(x)}
                title={x === null ? (lang === "hi" ? "समय और थीम के हिसाब से" : "Follows the time of day and your theme") : undefined}>
                {lang === "hi" ? { auto: "ऑटो", day: "दिन", sunset: "शाम", night: "रात" }[x || "auto"] : { auto: "Auto", day: "Day", sunset: "Dusk", night: "Night" }[x || "auto"]}</button>)}
            </div></div>
        </div>

        {!installed && <div className="um-app sm">
          <img src="/icons/icon-192.png" alt="" width="44" height="44" />
          <div><b>{t.install}</b><small>{t.instSub}</small></div>
          <button type="button" className="um-app-btn" onClick={install} aria-expanded={tip ? true : undefined}>{t.instBtn}</button>
          {tip && <p className="um-tip">{tip === "ios" ? t.iosHint : t.otherHint}</p>}
        </div>}
        {user && <button type="button" className="um-out" onClick={signOut}><Ic d={I.out} />{t.out}</button>}
      </div></>, document.body)}
    </div>
  );
}
