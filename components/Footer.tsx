import Link from "@/components/Link";
import Logo from "./Logo";
import Dither from "./sky/Dither";
import type { Category, Facet } from "@/lib/types";
import { DICT, type Lang } from "@/lib/i18n";
import { loc, bodyLabel } from "@/lib/util";
import { donateOn } from "@/lib/site";
import { InfoLink, siteInfo, siteNote } from "./SiteInfo";
import { listPaths } from "@/lib/listPath";

// The closing panel at the end of every page: a dark card with a faint yellow dither, a last nudge to search or upload,
// the biggest boards / universities / exams per category, and the site's own links.
export default function Footer({ cats, facets, lang }: { cats: Category[]; facets: Facet[]; lang: Lang }) {
  const t = DICT[lang]; const hi = lang === "hi";
  const byCat = (cid: string) => {
    const m = new Map<string, { id: string; name: string; n: number }>();
    for (const f of facets) if (f.category_id === cid) { const e = m.get(f.body_id); e ? (e.n += f.n) : m.set(f.body_id, { id: f.body_id, name: bodyLabel(lang, f), n: f.n }); }
    return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 5);
  };
  return (
    <footer className="footer rw-closing"><div className="rw-dark">
      <Dither base={0.045} bloom={0.42} bx={0.88} by={-0.05} sx={0.5} sy={0.4} />
      <div className="wrap">
        <div className="rw-close-row">
          <h2>{hi ? <>परीक्षा आने वाली है? <span>पिछले साल का पेपर बस एक खोज दूर है।</span></> : <>Exam coming up? <span>Last year&apos;s paper is one search away.</span></>}</h2>
          <div className="rw-actions"><Link className="rw-btn sun" href="/papers">{hi ? "पेपर खोजें" : "Search papers"}</Link><Link className="rw-btn ghost-light" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link></div>
        </div>
        <div className="rw-foot">
          <div><Link href="/" className="logo"><Logo size={30} /></Link><p>{t.lede}</p>
            <a className="rw-insta" href="https://www.instagram.com/rewindpyq/" target="_blank" rel="noopener noreferrer">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle cx="12" cy="12" r="4.3" /><circle cx="17.4" cy="6.6" r="0.6" fill="currentColor" /></svg>
              {hi ? <>Instagram पर <b>@rewindpyq</b> फ़ॉलो करें</> : <>Follow <b>@rewindpyq</b> on Instagram</>}
            </a></div>
          {cats.filter((c) => byCat(c.id).length > 0).slice(0, 4).map((c) => (
            <div key={c.id}><h4>{loc(lang, c.name, c.name_hi)}</h4>
              <ul>{byCat(c.id).map((b) => <li key={b.id}><Link href={listPaths(facets).path({ body: b.id }) || `/papers?body=${b.id}`}>{b.name}</Link></li>)}
                <li><Link href={`/papers?category=${c.id}`}>{t.seeAll}</Link></li></ul></div>
          ))}
        </div>
        <div className="rw-legal">
          <span>{siteNote(lang)}</span>
          <nav aria-label={hi ? "साइट जानकारी" : "About the site"}>
            {siteInfo(lang).slice(0, 1).map((l) => <InfoLink key={l.href} {...l} />)}
            <Link href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
            <Link href="/leaderboard">{hi ? "लीडरबोर्ड" : "Leaderboard"}</Link>
            <Link href="/guides">{hi ? "गाइड" : "Guides"}</Link>
            {donateOn() && <Link href="/support">{hi ? "सपोर्ट करें" : "Support Rewind"}</Link>}
            {siteInfo(lang).slice(1).map((l) => <InfoLink key={l.href} {...l} />)}
          </nav>
        </div>
      </div>
    </div></footer>
  );
}
