import { SITE_SHARE } from "@/lib/share";
import ShareButton from "@/components/ShareButton";
import { RecentStrip } from "@/components/RecentStrip";
import Link from "@/components/Link";
import { getFacetsPacked, popularSubjects } from "@/lib/data";
import { classLabel, loc } from "@/lib/util";
import QuickChips from "./QuickChips";
import { unpackFacets } from "@/lib/facetPack";
import { getLang } from "@/lib/lang";
import { SITE } from "@/lib/site";
import { getLbSummary, getLeaderboard } from "@/lib/leaderboardServer";
import { getCategories } from "@/lib/data";
import RequestPaper from "@/components/RequestPaper";
import SkyScene from "./SkyScene";
import SkySearch from "./SkySearch";
import SkyFinder from "./SkyFinder";
import "./sky.css";

const SHARE_SVG = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>;
const PLANE_SVG = <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M4 30 60 8 44 56 32 40Z" fill="#fff" /><path d="M32 40 60 8 26 36Z" fill="#dbe7f6" /><path d="M26 36 32 40 30 50Z" fill="#b9cbe4" /></svg>;

// The "Rewind Sky" home page: live sky and meadow, a search window rising from the grass, and the four-step finder.
export default async function SkyHome() {
  const lang = await getLang(); const hi = lang === "hi";
  const [cats, packed, top, lbs, pop] = await Promise.all([getCategories(), getFacetsPacked(), getLeaderboard("week", 1), getLbSummary(), popularSubjects()]);
  const facets = unpackFacets(packed);
  const total = facets.reduce((a, f) => a + f.n, 0);
  const lead = top[0];
  // quick links under the search box: the classes students open most (downloads), or, until there are any, the classes
  // with the most papers; QuickChips puts this student's own recent classes first
  const cls = new Map<string, { key: string; href: string; label: string; n: number; d: number }>();
  for (const f of facets) {
    const key = `${f.body_id}|${f.program_id}`; const x = cls.get(key);
    if (x) x.n += f.n; else cls.set(key, { key, href: `/papers?body=${f.body_id}&program=${f.program_id}`, label: classLabel(f.body_short || f.body, loc(lang, f.program, f.program_hi)), n: f.n, d: 0 });
  }
  const subjClass = new Map(facets.map((f) => [f.subject_id, `${f.body_id}|${f.program_id}`]));
  for (const p of pop) { const c = cls.get(subjClass.get(p.s) || ""); if (c) c.d += p.d; }
  const popular = [...cls.values()].sort((a, b) => b.d - a.d || b.n - a.n).slice(0, 6).map(({ key, href, label }) => ({ key, href, label }));

  return (
    <main className="sky-home">
      
      <section className="sky-hero">
        <SkyScene />
        <div className="wrap sky-copy">
          <h1>{hi ? <>हर पिछले साल का पेपर,<br />एक ही जगह</> : <>Every pyq paper,<br />in one place</>}</h1>
          <div className="sky-window">
            <SkySearch lang={lang} />
            <QuickChips popular={popular} label={hi ? "लोकप्रिय" : "Popular"} />
          </div>
        </div>
      </section>

      <section className="sky-sec sky-browse"><div className="wrap">
        <div className="sky-head"><div><span className="sky-eye">{hi ? "ब्राउज़" : "Browse"}</span><h2>{hi ? <>कुछ ही टैप में <i>अपना पेपर</i></> : <>Find your paper in <i>a few taps</i></>}</h2><p>{hi ? "पहले चुनें कहाँ पढ़ते हैं, फिर बोर्ड, क्लास और विषय।" : "Pick where you study, then your board, class and subject."}</p></div>
          <Link className="sky-link" href="/papers">{hi ? `सभी ${total.toLocaleString("en-IN")} पेपर देखें` : `See all ${total.toLocaleString("en-IN")} papers`} →</Link></div>
        <SkyFinder cats={cats} lang={lang} />
        <div className="sky-req"><RequestPaper lang={lang} /></div>
        <RecentStrip lang={lang} />
      </div></section>

      {/* the same sky as the rest of the page (day, sunset or night), like the Contribute card below */}
      <section className="sky-sec"><div className="wrap"><div className="sky-takeoff sky-lbcard">
        <span className="sky-eye">{hi ? "पेपर हीरो लीडरबोर्ड" : "Paper Hero leaderboard"}</span>
        <h2>{lead ? (hi ? <>इस हफ़्ते के पेपर हीरो: <i>{lead.name}</i></> : <>This week&apos;s Paper Hero: <i>{lead.name}</i></>) : (hi ? <>इस हफ़्ते के <i>पहले</i> पेपर हीरो बनें</> : <>Be this week&apos;s <i>first</i> Paper Hero</>)}</h2>
        <p>{lead ? (hi ? `${lead.papers} पेपर इस हफ़्ते शेयर किए। आपके एक पेपर से भी जूनियर्स की मदद होती है।` : `${lead.papers} paper${lead.papers > 1 ? "s" : ""} shared this week. Every paper you add helps your juniors — get your name on the board.`)
          : (hi ? "हर अप्रूव्ड पेपर एक पॉइंट है। हफ़्ते की रैंकिंग हर सोमवार नई शुरू होती है।" : "Every approved paper you upload is one point. The weekly board starts fresh every Monday, so anyone can reach the top.")}</p>
        {lbs.students >= 10 && <p className="sky-lbstat">{hi ? <>अब तक <b>{lbs.students}</b> स्टूडेंट्स ने <b>{lbs.papers}</b> पेपर शेयर किए</> : <>So far, <b>{lbs.students}</b> {lbs.students === 1 ? "student has" : "students have"} shared <b>{lbs.papers}</b> papers</>}</p>}
        <div className="sky-cta"><Link className="sky-btn w" href="/leaderboard">{hi ? "लीडरबोर्ड देखें" : "See the leaderboard"} →</Link></div>
      </div></div></section>

      <section className="wrap"><div className="sky-takeoff">
        <span className="sky-eye">{hi ? "योगदान" : "Contribute"}</span>
        <h2>{hi ? <>पिछले साल का पेपर जूनियर्स के लिए अपलोड करें</> : <>Upload last year&apos;s paper for your juniors</>}</h2>
        <p>{hi ? "फ़ोटो या PDF, कोई भी फ़ोन। हम साफ़ करके सही बोर्ड, विषय और साल में रखते हैं — आपके नाम के साथ।" : "Photos or a PDF, any phone works. We clean it up and file it under the right board, subject and year — credited to you."}</p>
        <div className="sky-cta"><Link className="sky-btn w" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link><ShareButton data={SITE_SHARE} hi={hi} className="sky-btn ghost">{SHARE_SVG}{hi ? "दोस्तों के साथ शेयर करें" : "Share with friends"}</ShareButton></div>
        <div className="sky-bigplane">{PLANE_SVG}</div>
      </div></section>
    </main>
  );
}
