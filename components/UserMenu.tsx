"use client";
// Header menu: account (sign in / signed-in details / sign out), Plus, the categories (phones), the site's pages,
// preferences (notifications, language, dark mode), installing the app and the site's own links. A drawer from the
// right edge with a gap around it on computers, the whole height on phones (swiped right to close).
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/Link";
import { usePathname, useRouter } from "next/navigation";
import type { AuthUser as User } from "@/lib/authClient";
import { client } from "@/lib/authClient";
import { bye } from "./RouteVeil";
import { startSync } from "@/lib/savedSync";
import type { Lang } from "@/lib/i18n";
import { donateOn, PLUS_ON } from "@/lib/site";
import Prefs from "./Prefs";
import PlusOffer from "./PlusOffer";
import ShareButton from "./ShareButton";
import { useSheetDrag } from "./sheetDrag";
import { SITE_SHARE } from "@/lib/share";
import { usePlus } from "@/lib/plusClient";
import PlusCheer from "./PlusCheer";
import { InfoLink, siteInfo, siteNote } from "./SiteInfo";
import type { Category } from "@/lib/types";
import { loc } from "@/lib/util";
import { CAT_KEY, ICON } from "@/lib/catIcons";


const T = {
  en: { menu: "Menu", close: "Close menu", hi: "Hi there", guest: "Sign in to keep your saved papers on every device.", signin: "Sign in", create: "Create account", account: "My account", saved: "Saved papers", upload: "Upload a paper", browse: "Browse all papers", share: "Share Rewind with friends", install: "Install the Rewind app", instSub: "One tap from your home screen. Saved papers open offline.", instBtn: "Install", iosHint: "On iPhone: tap the Share button at the bottom of Safari, then “Add to Home Screen”.", otherHint: "Open your browser menu (⋮ at the top right) and tap “Install app” or “Add to Home screen”.", lb: "Leaderboard", lbNew: "New", support: "Support Rewind", prefs: "Preferences", out: "Sign out", synced: "Synced", request: "Request a paper", blog: "Blog", guides: "Guides", faq: "Help & FAQs" },
  hi: { menu: "मेन्यू", close: "मेन्यू बंद करें", hi: "नमस्ते", guest: "साइन इन करें, ताकि सेव पेपर हर डिवाइस पर मिलें।", signin: "साइन इन", create: "अकाउंट बनाएँ", account: "मेरा अकाउंट", saved: "सेव किए पेपर", upload: "पेपर अपलोड करें", browse: "सभी पेपर देखें", share: "दोस्तों के साथ शेयर करें", install: "Rewind ऐप इंस्टॉल करें", instSub: "होम स्क्रीन से एक टैप में खुलेगा। सेव पेपर बिना इंटरनेट भी खुलेंगे।", instBtn: "इंस्टॉल", iosHint: "iPhone पर: Safari में नीचे Share बटन दबाएँ, फिर “Add to Home Screen”।", otherHint: "ब्राउज़र मेन्यू (ऊपर दाईं ओर ⋮) खोलें और “Install app” या “Add to Home screen” दबाएँ।", lb: "लीडरबोर्ड", lbNew: "नया", support: "Rewind को सपोर्ट करें", prefs: "सेटिंग्स", out: "साइन आउट", synced: "सिंक", request: "पेपर का अनुरोध करें", blog: "ब्लॉग", guides: "गाइड", faq: "मदद और सवाल-जवाब" },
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
  plus: <path d="M12 5v14M5 12h14" />,
  blog: <path d="M4 20h16M6 16l1-4L16 3l3 3-9 9z" />,
  guide: <><path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" /><path d="M8 7h6" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.8M12 17.2v.1" /></>,
  dl: <><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M12 7v7m0 0-3-3m3 3 3-3M10 18h4" /></>,
};
const Ic = ({ d }: { d: React.JSX.Element }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;

export default function UserMenu({ lang, me, cats = [] }: { lang: Lang; me?: { a?: string; i?: string } | null; cats?: Category[] }) {
  const t = T[lang]; const path = usePathname();
  const [open, setOpen] = useState(false);
  // links here never prefetch (components/Link); the account page is asked for as a finger or pointer reaches the
  // picture, so its outline (app/account/loading.tsx) is ready by the tap instead of after a round trip
  const router = useRouter();
  const warm = { onPointerEnter: () => router.prefetch("/account"), onTouchStart: () => router.prefetch("/account"), onFocus: () => router.prefetch("/account") };
  const [user, setUser] = useState<User | null | undefined>(undefined);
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

  useEffect(() => {
    const sb = client; startSync();
    sb.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);
  const { close: glide } = useSheetDrag(panel, panel, () => setOpen(false), open, () => scrim.current, "right");
  useEffect(() => { setOpen(false); }, [path]);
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

  const signOut = () => { bye(); setOpen(false); };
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
      <button ref={btn} type="button" className={`um-btn um-trig${shown.signed ? " in" : ""}${plus ? " plus" : ""}`} aria-haspopup="dialog" aria-expanded={open} aria-label={open ? t.close : t.menu} onClick={() => (open ? glide() : setOpen(true))}>
        <Ic d={I.menu} />
        {plus && <span className="plus-chip">Plus</span>}
        {av}
      </button>
      <button type="button" className="circ um-trig um-left" aria-haspopup="dialog" aria-expanded={open} aria-label={open ? t.close : t.menu} onClick={() => (open ? glide() : setOpen(true))}><Ic d={I.menu} /></button>
      <Link {...warm} href="/account" className={`circ um-pic${shown.signed ? " in" : ""}${plus ? " plus" : ""}`} aria-label={plus ? `${t.account} · Plus` : t.account}>{av}</Link>
      {ready && plus && createPortal(<PlusCheer />, document.body)}
      {ready && createPortal(<>
      {open && <div ref={scrim} className="rw-scrim" aria-hidden="true" onClick={glide} />}
      <div ref={panel} className={`rw-dr${open ? " open" : ""}`} role="dialog" aria-modal="true" aria-label={t.menu} hidden={!open}>
        <div className="rw-dr-head"><b>{user && name ? `${lang === "hi" ? "नमस्ते" : "Hi"}, ${name.split(" ")[0]}` : t.hi}</b>
          <button type="button" className="rw-round" aria-label={t.close} onClick={glide}><Ic d={I.x} /></button></div>
        {user ? (
          <Link {...warm} href="/account" className="rw-dr-me">
            <span className="um-av lg">{avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> : initial}</span>
            <span><b>{name}{plus && <span className="plus-chip">Plus</span>}</b><small>{user.email}</small></span><Ic d={I.chev} />
          </Link>
        ) : <>
          <p className="rw-dr-sub">{t.guest}</p>
          <div className="rw-dr-two">
            <Link href={`/account?mode=signin${path && path !== "/" && !path.startsWith("/account") ? `&next=${encodeURIComponent(path)}` : ""}`} className="rw-btn ink">{t.signin}</Link>
            <Link href={`/account?mode=signup${path && path !== "/" && !path.startsWith("/account") ? `&next=${encodeURIComponent(path)}` : ""}`} className="rw-btn line">{t.create}</Link>
          </div>
        </>}
        {PLUS_ON && plus === null && <PlusOffer lang={lang} onClick={path === "/plus" ? () => setOpen(false) : undefined} />}
        {cats.length > 0 && <nav className="rw-dr-cats" aria-label={lang === "hi" ? "श्रेणियाँ" : "Categories"}>
          {cats.map((c) => <Link key={c.id} href={`/papers?category=${c.id}`}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[CAT_KEY(c.id, c.name)]} /></svg>{loc(lang, c.name, c.name_hi)}</Link>)}
        </nav>}
        <nav className="rw-dr-links" aria-label={t.menu}>
          {user && <Link href="/account"><Ic d={I.user} />{t.account}</Link>}
          <Link href="/upload"><Ic d={I.up} />{t.upload}</Link>
          <Link href="/request"><Ic d={I.plus} />{t.request}</Link>
          <Link href="/leaderboard"><Ic d={I.trophy} />{t.lb}</Link>
          <Link href="/blog"><Ic d={I.blog} />{t.blog}</Link>
          <Link href="/guides"><Ic d={I.guide} />{t.guides}</Link>
          <Link href="/faq"><Ic d={I.help} />{t.faq}</Link>
          <ShareButton data={SITE_SHARE} hi={lang === "hi"}><Ic d={I.share} />{t.share}</ShareButton>
          {donateOn() && <Link href="/support"><Ic d={I.heart} />{t.support}</Link>}
        </nav>
        <div className="rw-dr-sec">
          <h3>{t.prefs}</h3>
          {/* mounted again each time the menu opens, so it shows what is set right now */}
          <Prefs key={String(open)} lang={lang} onNotify={() => setOpen(false)} />
        </div>
        {!installed && <div className="rw-dr-install">
          <span className="ic"><Ic d={I.dl} /></span>
          <span><b>{t.install}</b><small>{t.instSub}</small></span>
          <button type="button" className="rw-btn ink" onClick={install} aria-expanded={tip ? true : undefined}>{t.instBtn}</button>
          {tip && <p className="rw-dr-tip">{tip === "ios" ? t.iosHint : t.otherHint}</p>}
        </div>}
        {user && <button type="button" className="rw-dr-out" onClick={signOut}><Ic d={I.out} />{t.out}</button>}
        <div className="rw-dr-foot"><nav aria-label={lang === "hi" ? "साइट जानकारी" : "About the site"}>{siteInfo(lang).map((l) => <InfoLink key={l.href} {...l} onClick={() => setOpen(false)} />)}</nav><p>{siteNote(lang)}</p></div>
      </div></>, document.body)}
    </div>
  );
}
