import Link from "@/components/Link";
import Logo from "./Logo";
import { DICT, type Lang } from "@/lib/i18n";
import { donateOn } from "@/lib/site";
import { InfoLink, siteInfo, siteNote } from "./SiteInfo";

// The end of every page: the mark, what Rewind is, and where to follow it — on the page's own colour, nothing boxed.
// (It used to be a dark panel with another "search or upload" nudge and five columns of board links; the nudge is on
// every page already and the links belong to the finder.) The policy links stay: payments require them to be reachable.
export default function Footer({ lang }: { lang: Lang }) {
  const t = DICT[lang]; const hi = lang === "hi";
  return (
    <footer className="footer rw-end">
      <div className="wrap">
        <div className="rw-end-brand">
          <Link href="/" className="logo"><Logo size={30} /></Link>
          <p>{t.lede}</p>
          <a className="rw-insta" href="https://www.instagram.com/rewindpyq/" target="_blank" rel="noopener noreferrer">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle cx="12" cy="12" r="4.3" /><circle cx="17.4" cy="6.6" r="0.6" fill="currentColor" /></svg>
            {hi ? <>Instagram पर <b>@rewindpyq</b> फ़ॉलो करें</> : <>Follow <b>@rewindpyq</b> on Instagram</>}
          </a>
        </div>
        <div className="rw-legal">
          <span>{siteNote(lang)}</span>
          <nav aria-label={hi ? "साइट जानकारी" : "About the site"}>
            {siteInfo(lang).slice(0, 1).map((l) => <InfoLink key={l.href} {...l} />)}
            <Link href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
            <Link href="/leaderboard">{hi ? "लीडरबोर्ड" : "Leaderboard"}</Link>
            <Link href="/blog">{hi ? "ब्लॉग" : "Blog"}</Link>
            <Link href="/guides">{hi ? "गाइड" : "Guides"}</Link>
            <Link href="/faq">{hi ? "सवाल-जवाब" : "FAQs"}</Link>
            {donateOn() && <Link href="/support">{hi ? "सपोर्ट करें" : "Support Rewind"}</Link>}
            {siteInfo(lang).slice(1).map((l) => <InfoLink key={l.href} {...l} />)}
          </nav>
        </div>
      </div>
    </footer>
  );
}
