import Link from "next/link";
import Logo from "./Logo";
import type { Category, Facet } from "@/lib/types";
import { DICT, type Lang } from "@/lib/i18n";
import { loc, bodyLabel } from "@/lib/util";
import { SITE, donateOn } from "@/lib/site";

export default function Footer({ cats, facets, lang }: { cats: Category[]; facets: Facet[]; lang: Lang }) {
  const t = DICT[lang];
  const byCat = (cid: string) => {
    const m = new Map<string, { id: string; name: string; n: number }>();
    for (const f of facets) if (f.category_id === cid) { const e = m.get(f.body_id); e ? (e.n += f.n) : m.set(f.body_id, { id: f.body_id, name: bodyLabel(lang, f), n: f.n }); }
    return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 5);
  };
  return (
    <footer className="footer"><div className="wrap">
      <div className="fgrid">
        <div><Link href="/" className="logo" style={{ fontSize: "1.2rem" }}><Logo size={28} /></Link><p style={{ marginTop: 10, maxWidth: "24em" }}>{t.lede}</p></div>
        {cats.filter((c) => byCat(c.id).length > 0).slice(0, 4).map((c) => (
          <div key={c.id}><h4>{loc(lang, c.name, c.name_hi)}</h4>
            <ul>{byCat(c.id).map((b) => <li key={b.id}><Link href={`/papers?body=${b.id}`}>{b.name}</Link></li>)}
              <li><Link href={`/papers?category=${c.id}`}>{t.seeAll} →</Link></li></ul></div>
        ))}
      </div>
      <nav className="flinks" aria-label={lang === "hi" ? "साइट जानकारी" : "About the site"}>
        <Link href="/about">{lang === "hi" ? "हमारे बारे में" : "About"}</Link>
        <Link className="fl-wide" href="/upload">{lang === "hi" ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
        <Link className="fl-wide" href="/leaderboard">{lang === "hi" ? "लीडरबोर्ड" : "Leaderboard"}</Link>
        {donateOn() && <Link className="fl-wide" href="/support">{lang === "hi" ? "सपोर्ट करें" : "Support Rewind"}</Link>}
        <a href="mailto:rkritesh2580@gmail.com">{lang === "hi" ? "संपर्क" : "Contact"}</a>
        <Link href="/privacy">{lang === "hi" ? "प्राइवेसी" : "Privacy"}</Link>
        <Link href="/terms">{lang === "hi" ? "नियम" : "Terms"}</Link>
        <Link href="/removal">{lang === "hi" ? "पेपर हटवाएँ" : "Removal requests"}</Link>
      </nav>
      <p className="fnote" style={{ letterSpacing: 0 }}>© {new Date().getFullYear()} {SITE.name} · {t.footer}</p>
    </div></footer>
  );
}
