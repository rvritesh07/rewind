"use client";
import NextLink from "next/link";
import { SuggestList, useSuggestBox } from "./SearchSuggest";
import { useEffect, useRef, useState, useTransition } from "react";
import { say, hush, pickSay } from "./StatusBox";
import { buzz } from "@/lib/sound";
import { usePathname, useRouter } from "next/navigation";
import Link from "@/components/Link";
import Anim from "./Anim";
import { DICT, type Lang } from "@/lib/i18n";
import { pushSearch } from "@/lib/recent";
import { IBook, IHome, ISearch, IUpload } from "./Icons";
import { readSaved, writeSaved, startSync, toggleSaved } from "@/lib/savedSync";

export { readSaved, writeSaved };
export function useSaved() {
  const [ids, setIds] = useState<string[]>([]); const [ready, setReady] = useState(false); // ready: this phone's list has been read
  useEffect(() => { startSync(); const f = () => { setIds(readSaved()); setReady(true); }; f(); window.addEventListener("rw-saved", f); window.addEventListener("storage", f); return () => { window.removeEventListener("rw-saved", f); window.removeEventListener("storage", f); }; }, []);
  const toggle = (id: string) => { toggleSaved(id); };
  return { ids, ready, toggle, has: (id: string) => ids.includes(id) };
}

export function SaveButton({ id, lang, big = false }: { id: string; lang: Lang; big?: boolean }) {
  const { has, toggle: flip } = useSaved(); const t = DICT[lang]; const on = has(id);
  // each tap replays a short pop on the bookmark (a bigger bounce when saving), so the tap is felt, not just the toast
  const [pop, setPop] = useState(0);
  const toggle = (x: string) => { flip(x); setPop((n) => n + 1); if (on) { buzz(6); say("Removed from saved", "सेव से हटाया", { ok: true }); } else { buzz(10); say("Saved to your list", "आपकी लिस्ट में सेव हुआ", { ok: true }); } };
  const icon = <span key={pop} className={pop ? (on ? "sv-ic sv-in" : "sv-ic sv-out") : "sv-ic"}><IBook /></span>;
  return big
    ? <button className="btn sv-btn" type="button" aria-pressed={on} onClick={() => toggle(id)}>{icon}{on ? t.savedOn : t.save}</button>
    : <button className="btn icon sv-btn" type="button" aria-pressed={on} aria-label={on ? t.savedOn : t.save} onClick={() => toggle(id)}>{icon}</button>;
}

export function SavedCount({ lang }: { lang: Lang }) {
  const { ids } = useSaved();
  return <Link href="/saved" className="saved-btn"><IBook />{DICT[lang].saved}{ids.length > 0 && <> <span className="cnt">{ids.length}</span></>}</Link>;
}

export function LangToggle({ lang }: { lang: Lang }) {
  const router = useRouter(); const [pending, start] = useTransition();
  useEffect(() => { if (!pending) hush(); }, [pending]);
  const set = (l: Lang) => {
    if (l === lang) return;
    document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
    say(l === "hi" ? "Switching to हिंदी…" : "Switching to English…", l === "hi" ? "हिंदी में बदल रहे हैं…" : "English में बदल रहे हैं…");
    start(() => router.refresh());
  };
  return (
    <div className="lang" role="group" aria-label={DICT[lang].lang}>
      <button type="button" aria-pressed={lang === "en"} onClick={() => set("en")}>EN</button>
      <button type="button" aria-pressed={lang === "hi"} onClick={() => set("hi")}>हिं</button>
    </div>
  );
}

export function BottomNav({ lang }: { lang: Lang; shareUrl?: string }) {
  const real = usePathname(); const t = DICT[lang];
  // the tapped tab lights up at once, not when the next page has finished loading (that delay made the pill jump)
  const [tap, setTap] = useState<string | null>(null);
  useEffect(() => setTap(null), [real]);
  const path = tap ?? real;
  // offline, the app can't fetch the next tab's page, and used to wait for that to fail before showing anything: open it
  // straight away instead, so the service worker answers with the kept page or the offline page
  // Home and Saved open from the phone's copy; Search and Upload need the internet, so they open a small offline screen
  // right here (an animation, what's going on, the way to saved papers) and go on to the tab by themselves once back online
  const [off, setOff] = useState<"/papers" | "/upload" | null>(null);
  const go = (h: string) => (e: { preventDefault(): void }) => {
    if (navigator.onLine) { setOff(null); setTap(h); return; }
    e.preventDefault();
    if (h === "/" || h === "/saved") { setTap(h); location.assign(h); return; }
    setTap(h); setOff(h as "/papers" | "/upload");
  };
  useEffect(() => {
    if (!off) return;
    const back = () => location.assign(off);
    addEventListener("online", back); return () => removeEventListener("online", back);
  }, [off]);
  // the tabs' loading screens are fetched ahead only once the page has loaded and gone quiet, so the first load never
  // waits on them (they competed with it in PageSpeed)
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const ric = (window as Window & { requestIdleCallback?: (f: () => void, o?: object) => number }).requestIdleCallback;
    const warmUp = () => { setWarm(true); if (getComputedStyle(document.querySelector(".bnav")!).display !== "none") void import("@/lib/anims").then((A) => Promise.all([import("lottie-web/build/player/lottie_light"), A.ANIMS.search(), A.ANIMS.paper()])).catch(() => {}); };
    const later = () => (ric ? ric(warmUp, { timeout: 4000 }) : setTimeout(warmUp, 2500));
    if (document.readyState === "complete") later(); else addEventListener("load", later, { once: true });
    return () => removeEventListener("load", later);
  }, []);
  const ahead = warm ? undefined : false;
  // typing on a phone: the tab bar steps aside, so it doesn't ride on top of the keyboard and cover the form
  useEffect(() => {
    const field = (t: EventTarget | null) => t instanceof HTMLElement && (/^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === "INPUT" && !/^(checkbox|radio|button|submit|range|file)$/.test((t as HTMLInputElement).type)));
    const on = (e: FocusEvent) => { if (field(e.target)) document.documentElement.classList.add("typing"); };
    const off = (e: FocusEvent) => { if (field(e.target) && !field(e.relatedTarget)) document.documentElement.classList.remove("typing"); };
    addEventListener("focusin", on); addEventListener("focusout", off);
    return () => { removeEventListener("focusin", on); removeEventListener("focusout", off); };
  }, []);
  return (
    <>{off && <OfflineTab tab={off} lang={lang} close={() => { setOff(null); setTap(null); }} />}
    <nav className="bnav" aria-label="App">
      {/* the other tabs fetch only their loading screen ahead, after the page has loaded (Next's default for a page built per
          visit: the layout and loading.tsx, not the page), so a tap switches at once instead of waiting ~0.3 s for the server */}
      {/* Home is fetched ahead in full (once, kept a few minutes): coming back to it is the tap students make most, and
          its loading screen flashed every time */}
      <NextLink href="/" prefetch onClick={go("/")} className={path === "/" ? "on" : ""}><IHome />{t.home}</NextLink>
      <NextLink href="/papers" prefetch={ahead} onClick={go("/papers")} className={path.startsWith("/papers") ? "on" : ""}><ISearch />{t.search}</NextLink>
      <NextLink href="/saved" prefetch={ahead} onClick={go("/saved")} className={path === "/saved" ? "on" : ""}><IBook />{t.saved}</NextLink>
      <NextLink href="/upload" prefetch={ahead} onClick={go("/upload")} className={path === "/upload" ? "on" : ""}><IUpload />{lang === "hi" ? "अपलोड" : "Upload"}</NextLink>
    </nav></>
  );
}

// what Search or Upload shows on a phone that's offline: the tab's own animation, one line on why, and the way to the
// papers that do open (saved ones); it leaves by itself once the internet is back
function OfflineTab({ tab, lang, close }: { tab: "/papers" | "/upload"; lang: Lang; close: () => void }) {
  const hi = lang === "hi"; const up = tab === "/upload";
  return (
    <section className="bn-off" role="dialog" aria-modal="true" aria-labelledby="bn-off-h">
      <button type="button" className="bn-off-x" onClick={close} aria-label={hi ? "बंद करें" : "Close"}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
      <Anim name={up ? "paper" : "search"} size={150} />
      <h2 id="bn-off-h">{hi ? "आप ऑफ़लाइन हैं" : "You're offline"}</h2>
      <p>{up ? (hi ? "पेपर अपलोड करने के लिए इंटरनेट चाहिए। इंटरनेट लौटते ही अपलोड अपने आप खुल जाएगा।" : "Uploading a paper needs the internet. Upload opens by itself as soon as you're back online.")
        : (hi ? "पेपर खोजने के लिए इंटरनेट चाहिए। इंटरनेट लौटते ही सर्च अपने आप खुल जाएगी।" : "Searching needs the internet. Search opens by itself as soon as you're back online.")}</p>
      <p className="bn-off-s">{hi ? "तब तक, आपके सेव किए पेपर बिना इंटरनेट के खुलते हैं।" : "Meanwhile, your saved papers open without internet."}</p>
      <a className="rw-btn ink" href="/saved">{hi ? "सेव किए पेपर खोलें" : "Open saved papers"}</a>
    </section>);
}

export function BigSearch({ lang, initial = "" }: { lang: Lang; initial?: string }) {
  const router = useRouter(); const t = DICT[lang];
  const sb = useSuggestBox(lang, (h) => { pickSay(h); router.push(h); }); const [touched, setTouched] = useState(false); const q = touched ? sb.q : initial;
  return (
    <form className="big-search" style={{ position: "relative" }} role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) { pushSearch(q); router.push(`/papers?q=${encodeURIComponent(q.trim())}`); } }}>
      <ISearch /><label className="sr" htmlFor="bq">{t.search}</label>
      <input id="bq" type="search" value={q} onChange={(e) => { setTouched(true); sb.setQ(e.target.value); }} onKeyDown={sb.onKeyDown} onFocus={() => sb.setOpen(true)} onBlur={() => sb.setOpen(false)} autoComplete="off" role="combobox" aria-expanded={sb.open && sb.list.length > 0} aria-autocomplete="list" placeholder={t.sph} enterKeyHint="search" />
      <SuggestList q={touched ? q : ""} lang={lang} open={sb.open} list={sb.list} active={sb.active} setActive={sb.setActive} onPick={(x) => { sb.setOpen(false); if (touched) pushSearch(q); pickSay(x.href); router.push(x.href); }} />
      <button type="submit">{t.search}</button>
    </form>
  );
}

export function ChatPlay({ children }: { children: React.ReactNode }) {
  const [play, setPlay] = useState(false);
  useEffect(() => {
    const el = document.querySelector(".chat2"); const go = () => setPlay(true); const tm = setTimeout(go, 9000);
    let io: IntersectionObserver | undefined;
    try { io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { go(); io?.disconnect(); } }, { threshold: 0.4 }); if (el) io.observe(el); } catch { go(); }
    return () => { clearTimeout(tm); io?.disconnect(); };
  }, []);
  return <div className={`chat2${play ? " play" : ""}`} aria-hidden="true">{children}</div>;
}

export function ThemeToggle({ lang }: { lang: Lang }) {
  const flip = () => {
    const root = document.documentElement;
    const cur = root.dataset.theme || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = cur === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", next === "dark" ? "#111A33" : "#FFFFFF"));
  };
  const label = lang === "hi" ? "लाइट / डार्क थीम" : "Switch light or dark theme";
  return (
    <button type="button" className="tt" onClick={flip} aria-label={label} title={label}>
      <svg className="i-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
      <svg className="i-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
    </button>
  );
}

// Retyped papers have no stored file: the browser makes the PDF (phones save it straight away; laptops show "Save as PDF").
export function PrintButton({ label, className = "btn dl", auto = false }: { label: React.ReactNode; className?: string; auto?: boolean }) {
  useEffect(() => { if (auto) { const t = setTimeout(() => window.print(), 600); return () => clearTimeout(t); } }, [auto]);
  return <button type="button" className={className} onClick={() => window.print()}>{label}</button>;
}

// pages visited in this tab, so Back knows whether there is a page of ours to go back to (in-app moves don't change
// document.referrer). A move to the page before the last one is a Back: it pops instead of pushing.
const trail: string[] = [];
export function useTrail() {
  const path = usePathname();
  useEffect(() => { const here = location.pathname + location.search; if (trail[trail.length - 2] === here) trail.pop(); else if (trail[trail.length - 1] !== here) trail.push(here); }, [path]);
}
/** A round back button: goes back if you came from another page of this site, otherwise to `to` (a plain link without JavaScript). */
// A page with steps of its own (sign-in: email → password) lets the header's Back step back through them first.
let stepBack: (() => boolean) | null = null;
export function setStepBack(f: (() => boolean) | null) { stepBack = f; }

export function BackButton({ to, label }: { to: string; label: string }) {
  const router = useRouter();
  return (
    <a className="circ" href={to} aria-label={label} onClick={(e) => {
      if (e.metaKey || e.ctrlKey) return;
      if (stepBack?.()) { e.preventDefault(); return; }
      let ours = trail.length > 1;
      try { ours ||= !!document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1; } catch { /* plain link */ }
      if (ours) { e.preventDefault(); router.back(); }
    }}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg></a>);
}

/** The header's back button: on every page except the home page. */
export function HeaderBack({ lang }: { lang: Lang }) {
  const path = usePathname(); useTrail();
  if (path === "/") return null;
  return <span className="hd-back"><BackButton to="/" label={lang === "hi" ? "वापस" : "Back"} /></span>;
}

/** A paper's first-page picture for lists; if it can't be drawn, a plain page icon instead (never a broken image). */
export function PaperThumb({ id, fallback, wide = false, first = false }: { id: string; fallback: React.ReactNode; wide?: boolean; first?: boolean }) {
  const [bad, setBad] = useState(false); const [wait, setWait] = useState(false); const ref = useRef<HTMLImageElement>(null);
  // a picture that failed before the page woke up never fires onError again: check it once on mount. One still on its way
  // fades in when it lands (a picture already there is simply shown, so the first cards never wait for the page's script)
  useEffect(() => { const i = ref.current; if (!i) return; if (i.complete) { if (i.naturalWidth === 0) setBad(true); else i.classList.add("th-in"); } else setWait(true); }, []);
  if (bad) return <>{fallback}</>;
  const img = <img ref={ref} src={`/api/thumb/${id}${wide ? "?v=card2" : ""}`} alt="" loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined} decoding="async" width={wide ? 480 : 44} height={wide ? 336 : 58}
    className={wait ? "th-wait" : undefined} onLoad={(e) => e.currentTarget.classList.add("th-in")} onError={() => setBad(true)} />;
  // the card's picture: a soft glow drifts behind it while it loads (components/thumb.css)
  return wide ? <><i className="th-glow" aria-hidden="true" />{img}</> : img;
}

/** The paper's bottom bar on phones (download, save). Steps aside while the page's own download button is on screen,
 *  so there are never two "Download PDF" buttons at once. */
export function PaperBar({ label, children }: { label: string; children: React.ReactNode }) {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const own = document.querySelector(".rw-side .dl"); if (!own) return;
    const io = new IntersectionObserver(([e]) => setOff(e.isIntersecting)); io.observe(own);
    return () => io.disconnect();
  }, []);
  return <div className="pact" role="toolbar" aria-label={label} data-off={off || undefined}>{children}</div>;
}
