import Link from "@/components/Link";
import Logo from "./Logo";
import type { Category, Facet } from "@/lib/types";
import { DICT, type Lang } from "@/lib/i18n";
import { loc, bodyLabel } from "@/lib/util";
import { donateOn } from "@/lib/site";
import { InfoLink, siteInfo, siteNote } from "./SiteInfo";
import { listPaths } from "@/lib/listPath";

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
            <ul>{byCat(c.id).map((b) => <li key={b.id}><Link href={listPaths(facets).path({ body: b.id }) || `/papers?body=${b.id}`}>{b.name}</Link></li>)}
              <li><Link href={`/papers?category=${c.id}`}>{t.seeAll} →</Link></li></ul></div>
        ))}
      </div>
      <nav className="flinks" aria-label={lang === "hi" ? "साइट जानकारी" : "About the site"}>
        {siteInfo(lang).slice(0, 1).map((l) => <InfoLink key={l.href} {...l} />)}
        <Link className="fl-wide" href="/upload">{lang === "hi" ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
        <Link className="fl-wide" href="/leaderboard">{lang === "hi" ? "लीडरबोर्ड" : "Leaderboard"}</Link>
        <Link className="fl-wide" href="/guides">{lang === "hi" ? "गाइड" : "Guides"}</Link>
        {donateOn() && <Link className="fl-wide" href="/support">{lang === "hi" ? "सपोर्ट करें" : "Support Rewind"}</Link>}
        {siteInfo(lang).slice(1).map((l) => <InfoLink key={l.href} {...l} />)}
      </nav>
      <p className="fnote" style={{ letterSpacing: 0 }}>{siteNote(lang)}</p>
    </div></footer>
  );
}
