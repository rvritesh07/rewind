"use client";
import { SuggestList, useSuggestBox } from "./SearchSuggest";
import { useEffect, useState, useTransition } from "react";
import { say, hush, pickSay } from "./StatusBox";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { DICT, type Lang } from "@/lib/i18n";
import { IBook, IHome, ISearch, IUpload } from "./Icons";
import { readSaved, writeSaved, startSync, toggleSaved } from "@/lib/savedSync";

export { readSaved, writeSaved };
export function useSaved() {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => { startSync(); const f = () => setIds(readSaved()); f(); window.addEventListener("rw-saved", f); window.addEventListener("storage", f); return () => { window.removeEventListener("rw-saved", f); window.removeEventListener("storage", f); }; }, []);
  const toggle = (id: string) => { toggleSaved(id); };
  return { ids, toggle, has: (id: string) => ids.includes(id) };
}

export function SaveButton({ id, lang, big = false }: { id: string; lang: Lang; big?: boolean }) {
  const { has, toggle: flip } = useSaved(); const t = DICT[lang]; const on = has(id);
  const toggle = (x: string) => { flip(x); if (on) say("Removed from saved", "सेव से हटाया", { ok: true }); else say("Saved to your list", "आपकी लिस्ट में सेव हुआ", { ok: true }); };
  return big
    ? <button className="btn" type="button" aria-pressed={on} onClick={() => toggle(id)}><IBook />{on ? t.savedOn : t.save}</button>
    : <button className="btn icon" type="button" aria-pressed={on} aria-label={t.save} onClick={() => toggle(id)}><IBook /></button>;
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
  const path = tap ?? real; const go = (h: string) => () => setTap(h);
  return (
    <nav className="bnav" aria-label="App">
      <Link href="/" onClick={go("/")} className={path === "/" ? "on" : ""}><IHome />{t.home}</Link>
      <Link href="/papers" onClick={go("/papers")} className={path.startsWith("/papers") ? "on" : ""}><ISearch />{t.search}</Link>
      <Link href="/saved" onClick={go("/saved")} className={path === "/saved" ? "on" : ""}><IBook />{t.saved}</Link>
      <Link href="/upload" onClick={go("/upload")} className={path === "/upload" ? "on" : ""}><IUpload />{lang === "hi" ? "अपलोड" : "Upload"}</Link>
    </nav>
  );
}

export function BigSearch({ lang, initial = "" }: { lang: Lang; initial?: string }) {
  const router = useRouter(); const t = DICT[lang];
  const sb = useSuggestBox(lang, (h) => { pickSay(h); router.push(h); }); const [touched, setTouched] = useState(false); const q = touched ? sb.q : initial;
  return (
    <form className="big-search" style={{ position: "relative" }} role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/papers?q=${encodeURIComponent(q.trim())}`); }}>
      <ISearch /><label className="sr" htmlFor="bq">{t.search}</label>
      <input id="bq" type="search" value={q} onChange={(e) => { setTouched(true); sb.setQ(e.target.value); }} onKeyDown={sb.onKeyDown} onFocus={() => sb.setOpen(true)} onBlur={() => sb.setOpen(false)} autoComplete="off" role="combobox" aria-expanded={sb.open && sb.list.length > 0} aria-autocomplete="list" placeholder={t.sph} enterKeyHint="search" />
      <SuggestList q={touched ? q : ""} lang={lang} open={sb.open} list={sb.list} active={sb.active} setActive={sb.setActive} onPick={(x) => { sb.setOpen(false); pickSay(x.href); router.push(x.href); }} />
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

/** A round back button: goes back if you came from this site, otherwise to `to` (it is a plain link without JavaScript). */
export function BackButton({ to, label }: { to: string; label: string }) {
  const router = useRouter();
  return (
    <a className="circ" href={to} aria-label={label} onClick={(e) => {
      if (e.metaKey || e.ctrlKey) return;
      try { if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) { e.preventDefault(); router.back(); } } catch { /* plain link */ }
    }}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg></a>);
}
