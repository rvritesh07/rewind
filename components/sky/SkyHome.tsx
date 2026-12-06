import { SITE_SHARE } from "@/lib/share";
import ShareButton from "@/components/ShareButton";
import { RecentStrip } from "@/components/RecentStrip";
import Link from "@/components/Link";
import { getFacetsPacked, popularSubjects, searchPapers } from "@/lib/data";
import type { Paper } from "@/lib/types";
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
import SkySearch from "./SkySearch";
import SkyFinder from "./SkyFinder";
import Dither from "./Dither";
import { PaperThumb } from "../ClientBits";
import { unstable_cache } from "next/cache";
import "./sky.css";
import { listPaths } from "@/lib/listPath";

const SHARE_SVG = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>;
// the two cards' yellow strips: a small white podium (leaderboard) and a paper plane carrying a paper along its trail
const PODIUM_SVG = <svg className="sky-card-podium" viewBox="0 0 176 100" aria-hidden="true">
  <path d="M88 4l3.6 7.3 8 1.2-5.8 5.6 1.4 8-7.2-3.8-7.2 3.8 1.4-8-5.8-5.6 8-1.2z" fill="#16181D" />
  <g fill="#fff" fillOpacity=".9"><path d="M4 58a8 8 0 0 1 8-8h40v50H4z" /><path d="M60 36a8 8 0 0 1 8-8h40a8 8 0 0 1 8 8v64H60z" /><path d="M124 66h40a8 8 0 0 1 8 8v26h-48z" /></g>
  <g fill="#141B34" fontFamily="Inter, sans-serif" fontWeight="700" textAnchor="middle"><text x="30" y="80" fontSize="16">2</text><text x="88" y="66" fontSize="18">1</text><text x="146" y="90" fontSize="14">3</text></g>
</svg>;
const TRAIL_SVG = <svg className="sky-card-trail" viewBox="0 0 260 110" aria-hidden="true">
  <path d="M8 96C60 92 92 64 128 62s70 12 112-40" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="1 9" />
  <g transform="translate(70 50) rotate(-12)"><rect width="38" height="48" rx="5" fill="#fff" fillOpacity=".95" /><rect x="8" y="10" width="22" height="3" rx="1.5" fill="#C9D3E6" /><rect x="8" y="18" width="18" height="3" rx="1.5" fill="#C9D3E6" /><rect x="8" y="26" width="22" height="3" rx="1.5" fill="#C9D3E6" /><rect x="8" y="34" width="14" height="3" rx="1.5" fill="#C9D3E6" /></g>
</svg>;
const PLANE_SVG = <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M4 30 60 8 44 56 32 40Z" fill="#fff" /><path d="M32 40 60 8 26 36Z" fill="#dbe7f6" /><path d="M26 36 32 40 30 50Z" fill="#b9cbe4" /></svg>;

// The home page: a yellow panel (the logo's colour) with the headline, search and quick links, the newest papers rising
// from its foot, then the finder and the two cards. The headline and search need no data, so they are sent at once; the
// count, sources, covers, quick links and everything below stream in after (each with a placeholder of the same size).
export default async function SkyHome() {
  const lang = await getLang(); const hi = lang === "hi";
  return (
    <main className="sky-home">
      <HomeHero lang={lang} chips={<Suspense fallback={<ChipsAgain><ChipsHold /></ChipsAgain>}><Chips lang={lang} /></Suspense>} />
      <Suspense fallback={<LowerHold />}><HomeLower lang={lang} hi={hi} /></Suspense>
    </main>
  );
}

function HomeHero({ lang, chips }: { lang: Lang; chips: React.ReactNode }) {
  const hi = lang === "hi";
  return (
    <section className="rw-hero">
      <div className="rw-panel">
        <Dither />
        <div className="rw-copy">
          <h1>{hi ? "हर पिछले साल का पेपर, एक ही जगह" : "Every previous year paper, in one place"}</h1>
          <p className="rw-lead"><Suspense fallback={<strong>{hi ? "हज़ारों प्रश्न पत्र" : "Thousands of question papers"}</strong>}><PaperCount hi={hi} /></Suspense>{" "}
            {hi ? "स्कूल बोर्ड, एंट्रेंस एग्ज़ाम, यूनिवर्सिटी और सरकारी नौकरियों के। पढ़ना और डाउनलोड करना मुफ़्त।" : "from school boards, entrance exams, universities and government jobs. Free to read and download."}</p>
          <div className="rw-search"><SkySearch lang={lang} /></div>
          {chips}
          <Suspense fallback={<span className="rw-sources" aria-hidden="true" />}><Sources hi={hi} /></Suspense>
        </div>
        <Suspense fallback={<div className="rw-covers" aria-hidden="true" />}><Covers lang={lang} /></Suspense>
      </div>
    </section>
  );
}

async function PaperCount({ hi }: { hi: boolean }) {
  const n = unpackFacets(await getFacetsPacked()).reduce((a, f) => a + f.n, 0);
  return <strong>{n ? `${n.toLocaleString("en-IN")} ${hi ? "प्रश्न पत्र" : "question papers"}` : hi ? "हज़ारों प्रश्न पत्र" : "Thousands of question papers"}</strong>;
}

// who the papers come from: the short names of the bodies with the most papers, then how many bodies in all
async function Sources({ hi }: { hi: boolean }) {
  const by = new Map<string, { name: string; n: number }>();
  for (const f of unpackFacets(await getFacetsPacked())) { const b = by.get(f.body_id); if (b) b.n += f.n; else by.set(f.body_id, { name: f.body_short || f.body, n: f.n }); }
  if (!by.size) return <span className="rw-sources" aria-hidden="true" />;
  const top = [...by.values()].sort((a, b) => b.n - a.n).slice(0, 6);
  return (
    <Link className="rw-sources" href="/papers" aria-label={hi ? `सभी ${by.size} बोर्ड, यूनिवर्सिटी और परीक्षा संस्थाएँ देखें` : `See all ${by.size} boards, universities and exam bodies`}>
      <span className="rw-seals" aria-hidden="true">{top.map((b, i) => <span key={b.name} className={`rw-seal s${i % 3}`}>{seal(b.name)}</span>)}</span>
      <span className="rw-src-l">{hi ? <><b>{by.size} बोर्ड, यूनिवर्सिटी और परीक्षाओं</b> के पेपर</> : <>Papers from <b>{by.size} boards, universities and exam bodies</b></>}</span>
      <span className="rw-src-s"><b>{hi ? `${by.size} बोर्ड और परीक्षाएँ` : `${by.size} boards, universities & exams`}</b></span>
    </Link>);
}

// a short name as it is ("CBSE"), a long one as its initials (seals, and the popular links under the search) ("Indira Gandhi National Open University" → "IGNOU")
const seal = (name: string, max = 6) => (name.length <= max ? name : name.split(/[\s,]+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("").slice(0, 5) || name.slice(0, 5));

// a recent paper from each of the five bodies with the most papers (the newest alone are often one university's batch),
// from the cached paper index; kept for an hour so Home, drawn on every visit, never reads D1 for it
const coverPapers = unstable_cache(async () => {
  const n = new Map<string, number>();
  for (const f of unpackFacets(await getFacetsPacked())) n.set(f.body_id, (n.get(f.body_id) || 0) + f.n);
  const top = [...n].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => id);
  const lists = await Promise.all(top.map((body) => searchPapers({ body }, 1, 6).then((r) => r.items).catch(() => [] as Paper[])));
  return lists.map((l) => l.find((p) => p.file_path)).filter((p): p is Paper => !!p);
}, ["home-covers-v3"], { revalidate: 3600, tags: ["catalog"] });
async function Covers({ lang }: { lang: Lang }) {
  const papers = await coverPapers().catch(() => []);
  if (!papers.length) return <div className="rw-covers" aria-hidden="true" />;
  return (
    <nav className="rw-covers" aria-label={lang === "hi" ? "हाल ही में जोड़े गए पेपर" : "Recently added papers"}>
      {papers.map((p, i) => {
        const subject = loc(lang, p.subject, p.subject_hi);
        // a paper whose picture isn't drawn yet shows its header set in type
        const head = <span className="rw-cv-head"><b>{(p.body || p.body_short).toUpperCase()}</b><strong>{p.subject.toUpperCase()}</strong></span>;
        return (
          <Link key={p.id} className="rw-cover" href={`/paper/${p.id}`} prefetch={false} aria-label={`${subject}, ${p.body_short || p.body} ${p.year}`}>
            <span className="rw-cv-pic"><PaperThumb id={p.id} wide first={i < 3} fallback={head} /></span>
            <span className="rw-cv-t"><b>{subject}</b><small>{[p.body_short || p.body, p.year].join(" · ")}</small></span>
          </Link>);
      })}
    </nav>);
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
    if (x) x.n += f.n; else cls.set(key, { key, href: paths.path({ body: f.body_id, program: f.program_id }) || `/papers?body=${f.body_id}&program=${f.program_id}`, label: classLabel(seal(f.body_short || f.body, 12), loc(lang, f.program, f.program_hi)), n: f.n, d: 0 });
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

      {/* two cards side by side (stacked on phones): a yellow strip with a white drawing on top, then plain words and a button */}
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
