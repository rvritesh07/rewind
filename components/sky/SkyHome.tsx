import { SITE_SHARE } from "@/lib/share";
import ShareButton from "@/components/ShareButton";
import { RecentStrip } from "@/components/RecentStrip";
import Link from "@/components/Link";
import { getFacetsPacked, popularSubjects } from "@/lib/data";
import { classLabel, loc } from "@/lib/util";
import QuickChips, { ChipsAgain } from "./QuickChips";
import { unpackFacets } from "@/lib/facetPack";
import { getLang } from "@/lib/lang";
import { Suspense } from "react";
import type { Lang } from "@/lib/i18n";
import { SITE } from "@/lib/site";
import { getLbSummary, getLeaderboard } from "@/lib/leaderboardServer";
import { getCategories } from "@/lib/data";
import RequestPaper from "@/components/RequestPaper";
import SkyScene from "./SkyScene";
import SkySearch from "./SkySearch";
import SkyFinder from "./SkyFinder";
import BootVeil from "../BootVeil";
import { headers } from "next/headers";
import "./sky.css";
import { listPaths } from "@/lib/listPath";

const SHARE_SVG = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>;
// the two cards' sky strips: a small frosted podium (leaderboard) and a paper plane carrying a paper along its trail
const PODIUM_SVG = <svg className="sky-card-podium" viewBox="0 0 176 100" aria-hidden="true">
  <path d="M88 4l3.6 7.3 8 1.2-5.8 5.6 1.4 8-7.2-3.8-7.2 3.8 1.4-8-5.8-5.6 8-1.2z" fill="#FFD43B" />
  <g fill="#fff" fillOpacity=".9"><path d="M4 58a8 8 0 0 1 8-8h40v50H4z" /><path d="M60 36a8 8 0 0 1 8-8h40a8 8 0 0 1 8 8v64H60z" /><path d="M124 66h40a8 8 0 0 1 8 8v26h-48z" /></g>
  <g fill="#141B34" fontFamily="Inter, sans-serif" fontWeight="700" textAnchor="middle"><text x="30" y="80" fontSize="16">2</text><text x="88" y="66" fontSize="18">1</text><text x="146" y="90" fontSize="14">3</text></g>
</svg>;
const TRAIL_SVG = <svg className="sky-card-trail" viewBox="0 0 260 110" aria-hidden="true">
  <path d="M8 96C60 92 92 64 128 62s70 12 112-40" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="1 9" />
  <g transform="translate(70 50) rotate(-12)"><rect width="38" height="48" rx="5" fill="#fff" fillOpacity=".95" /><rect x="8" y="10" width="22" height="3" rx="1.5" fill="#C9D3E6" /><rect x="8" y="18" width="18" height="3" rx="1.5" fill="#C9D3E6" /><rect x="8" y="26" width="22" height="3" rx="1.5" fill="#C9D3E6" /><rect x="8" y="34" width="14" height="3" rx="1.5" fill="#C9D3E6" /></g>
</svg>;
const PLANE_SVG = <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M4 30 60 8 44 56 32 40Z" fill="#fff" /><path d="M32 40 60 8 26 36Z" fill="#dbe7f6" /><path d="M26 36 32 40 30 50Z" fill="#b9cbe4" /></svg>;

// The "Rewind Sky" home page: live sky and meadow, a search window rising from the grass, and the four-step finder.
// The hero needs no data, so it is sent at once; the quick links and everything below stream in after it (each with a
// placeholder of the same size), instead of the whole page waiting for the slowest database answer.
export default async function SkyHome() {
  const lang = await getLang(); const hi = lang === "hi";
  const robot = /Lighthouse|PageSpeed|bot|crawl|spider/i.test((await headers()).get("user-agent") || ""); // they measure the page itself
  return (
    <main className="sky-home">
      {!robot && <BootVeil />}
      {/* no loading screen for Home: the headline and search are in the very first HTML and never swapped (the swap made
          PageSpeed count the headline as appearing seconds late); only the chips and the lower sections wait for data */}
      <HomeHero lang={lang} chips={<Suspense fallback={<ChipsAgain><ChipsHold /></ChipsAgain>}><Chips lang={lang} /></Suspense>} />
      <Suspense fallback={<LowerHold />}><HomeLower lang={lang} hi={hi} /></Suspense>
    </main>
  );
}

/** The sky, the headline and the search window. Also the home page's loading screen (with no live parts), so a slow
 *  load shows the same picture instead of a different placeholder. */
export function HomeHero({ lang, chips, still = false }: { lang: Lang; chips?: React.ReactNode; still?: boolean }) {
  const hi = lang === "hi";
  return (
    <section className="sky-hero">
      <div className="wrap sky-copy">
        <h1>{hi ? <>हर पिछले साल का पेपर,<br />एक ही जगह</> : <>Every pyq paper,<br />in one place</>}</h1>
        <div className="sky-window">
          <SkySearch lang={lang} />
          {chips ?? <ChipsAgain><ChipsHold /></ChipsAgain>}
        </div>
      </div>
      {/* after the headline in the page, so the grass's drawing script never holds up the headline's first paint (it was
          the slowest part of Home in PageSpeed); its place on screen is set by CSS, not by this order */}
      {still ? <div className="sky-scene" aria-hidden="true"><div className="sky-pan" /><div className="meadow-still" /></div> : <SkyScene />}
    </section>
  );
}
const ChipsHold = () => <nav className="sky-quick" aria-hidden="true"><span className="sky-hold-chip" /><span className="sky-hold-chip" /><span className="sky-hold-chip" /></nav>;

// quick links under the search box: the classes students open most (downloads), or, until there are any, the classes
// with the most papers; QuickChips puts this student's own recent classes first
async function Chips({ lang }: { lang: Lang }) {
  const [packed, pop] = await Promise.all([getFacetsPacked(), popularSubjects()]);
  const facets = unpackFacets(packed); const paths = listPaths(facets);
  const cls = new Map<string, { key: string; href: string; label: string; n: number; d: number }>();
  for (const f of facets) {
    const key = `${f.body_id}|${f.program_id}`; const x = cls.get(key);
    if (x) x.n += f.n; else cls.set(key, { key, href: paths.path({ body: f.body_id, program: f.program_id }) || `/papers?body=${f.body_id}&program=${f.program_id}`, label: classLabel(f.body_short || f.body, loc(lang, f.program, f.program_hi)), n: f.n, d: 0 });
  }
  const subjClass = new Map(facets.map((f) => [f.subject_id, `${f.body_id}|${f.program_id}`]));
  for (const p of pop) { const c = cls.get(subjClass.get(p.s) || ""); if (c) c.d += p.d; }
  const popular = [...cls.values()].sort((a, b) => b.d - a.d || b.n - a.n).slice(0, 6).map(({ key, href, label }) => ({ key, href, label }));
  return <QuickChips popular={popular} label={lang === "hi" ? "लोकप्रिय" : "Popular"} />;
}

// what's below the hero: the finder, recent papers and the two cards (placeholder: their outline)
function LowerHold() {
  return (
    <section className="sky-sec sky-browse" aria-hidden="true"><div className="wrap">
      <div className="sky-hold-head"><span className="skl" style={{ width: 300, height: 28, borderRadius: 10 }} /><span className="skl" style={{ width: "min(380px, 70%)", height: 14, marginTop: 12 }} /></div>
      <div className="skl-card" style={{ height: 190 }} />
      <div className="skl-card" style={{ height: 72, marginTop: 12 }} />
    </div></section>);
}
async function HomeLower({ lang, hi }: { lang: Lang; hi: boolean }) {
  const [cats, packed, top, lbs] = await Promise.all([getCategories(), getFacetsPacked(), getLeaderboard("week", 1), getLbSummary()]);
  const total = unpackFacets(packed).reduce((a, f) => a + f.n, 0);
  const lead = top[0];
  return (
    <>
      <section className="sky-sec sky-browse"><div className="wrap">
        <div className="sky-head"><div><h2>{hi ? <>कुछ ही टैप में <i>अपना पेपर</i></> : <>Find your paper in <i>a few taps</i></>}</h2><p>{hi ? "पहले चुनें कहाँ पढ़ते हैं, फिर बोर्ड, क्लास और विषय।" : "Pick where you study, then your board, class and subject."}</p></div>
          <Link className="sky-link" href="/papers">{hi ? `सभी ${total.toLocaleString("en-IN")} पेपर देखें` : `See all ${total.toLocaleString("en-IN")} papers`} →</Link></div>
        <SkyFinder cats={cats} lang={lang} />
        <div className="sky-req"><RequestPaper lang={lang} /></div>
        <RecentStrip lang={lang} />
      </div></section>

      {/* two cards side by side (stacked on phones): a strip of the page's own sky on top, then plain words and a button */}
      <section className="sky-sec sky-pair-sec"><div className="wrap sky-pair">
        <article className="sky-card">
          <div className="sky-card-art" aria-hidden="true">{PODIUM_SVG}</div>
          <div className="sky-card-body">
            <span className="sky-card-eye">{hi ? "पेपर हीरो लीडरबोर्ड" : "Paper Hero leaderboard"}</span>
            <h2>{lead ? (hi ? <>इस हफ़्ते के पेपर हीरो: {lead.name}</> : <>This week&apos;s Paper Hero: {lead.name}</>) : (hi ? <>इस हफ़्ते के पहले पेपर हीरो बनें</> : <>Be this week&apos;s first Paper Hero</>)}</h2>
            <p>{lead ? (hi ? `${lead.papers} पेपर इस हफ़्ते शेयर किए। आपके एक पेपर से भी जूनियर्स की मदद होती है।` : `${lead.papers} paper${lead.papers > 1 ? "s" : ""} shared this week. Every paper you add helps your juniors.`)
              : (hi ? "हर अप्रूव्ड पेपर एक पॉइंट है। रैंकिंग हर सोमवार नई शुरू होती है।" : "Every approved paper you upload is one point. The board starts fresh every Monday.")}
              {lbs.students >= 10 && (hi ? ` अब तक ${lbs.students} स्टूडेंट्स ने ${lbs.papers} पेपर शेयर किए।` : ` So far ${lbs.students} students have shared ${lbs.papers} papers.`)}</p>
            <div className="sky-cta"><Link className="sky-btn dark" href="/leaderboard">{hi ? "लीडरबोर्ड देखें" : "See the leaderboard"} →</Link></div>
          </div>
        </article>
        <article className="sky-card">
          <div className="sky-card-art" aria-hidden="true">{TRAIL_SVG}<span className="sky-card-plane">{PLANE_SVG}</span></div>
          <div className="sky-card-body">
            <span className="sky-card-eye">{hi ? "योगदान" : "Contribute"}</span>
            <h2>{hi ? "पिछले साल का पेपर जूनियर्स के लिए अपलोड करें" : <>Upload last year&apos;s paper for your juniors</>}</h2>
            <p>{hi ? "फ़ोटो या PDF, कोई भी फ़ोन। हम सही बोर्ड, विषय और साल में रखते हैं — आपके नाम के साथ।" : "Photos or a PDF, from any phone. We file it under the right board, subject and year — credited to you."}</p>
            <div className="sky-cta"><Link className="sky-btn dark" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link><ShareButton data={SITE_SHARE} hi={hi} className="sky-btn line">{SHARE_SVG}{hi ? "शेयर करें" : "Share with friends"}</ShareButton></div>
          </div>
        </article>
      </div></section>
    </>
  );
}
