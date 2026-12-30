import Pic from "@/components/Pic";
import { livePosts } from "@/lib/blog";
import BlogCards from "@/components/blog/Cards";
import { SITE_SHARE } from "@/lib/share";
import ShareButton from "@/components/ShareButton";
import { RecentStrip } from "@/components/RecentStrip";
import Link from "@/components/Link";
import LbPodium from "@/components/LbPodium";
import { getFacetsPacked, popularSubjects, searchedThisWeek, searchPapers } from "@/lib/data";
import type { Filters, Paper } from "@/lib/types";
import { classLabel, loc, seal } from "@/lib/util";
import QuickChips, { ChipsAgain } from "./QuickChips";
import { unpackFacets } from "@/lib/facetPack";
import { getLang } from "@/lib/lang";
import { Suspense } from "react";
import type { Lang } from "@/lib/i18n";
import { getLbSummary, getLeaderboard } from "@/lib/leaderboardServer";
import { getCategories } from "@/lib/data";
import { PLANS, PLUS_ON } from "@/lib/site";
import { getProof } from "@/lib/feedback";
import { RateButton, Star } from "@/components/AskRating";
import RequestPaper from "@/components/RequestPaper";
import SkySearch from "./SkySearch";
import StepPicker from "./StepPicker";
import CoverLink from "./CoverLink";
import { LOGO } from "./logos";
import Dither from "./Dither";
import { PaperThumb } from "../ClientBits";
import { unstable_cache } from "next/cache";
import "./sky.css";
import { listPaths } from "@/lib/listPath";

// The home page: a yellow panel (the logo's colour) with the headline, search and quick links, papers students are looking for rising
// from its foot, then the step-by-step finder, recently viewed, and the upload and leaderboard panes. The headline and search need no data, so they are sent at once; the
// count, sources, quick links and everything below stream in after (each with a placeholder of the same size). The
// covers are kept for a day, so they are read before the page is sent: no empty card shapes, no second entrance.
export default async function SkyHome() {
  const lang = await getLang(); const hi = lang === "hi";
  return (
    <main className="sky-home">
      <HomeHero lang={lang} chips={<Suspense fallback={<ChipsAgain><ChipsHold /></ChipsAgain>}><Chips lang={lang} /></Suspense>} covers={await Covers({ lang })} />
      <Suspense fallback={<LowerHold />}><HomeLower lang={lang} hi={hi} /></Suspense>
    </main>
  );
}

function HomeHero({ lang, chips, covers }: { lang: Lang; chips: React.ReactNode; covers: React.ReactNode }) {
  const hi = lang === "hi";
  return (
    <section className="rw-hero">
      <div className="rw-panel">
        <Dither />
        <div className="rw-copy">
          <h1>{hi ? "हर पिछले साल का पेपर, एक ही जगह" : "Every previous year paper, in one place"}</h1>
          <p className="rw-lead"><Suspense fallback={<strong>{hi ? "हज़ारों प्रश्न पत्र" : "Thousands of question papers"}</strong>}><PaperCount hi={hi} /></Suspense>{" "}
            {hi ? "स्कूल बोर्ड, एंट्रेंस एग्ज़ाम, यूनिवर्सिटी और सरकारी नौकरियों के।" : "from school boards, entrance exams, universities and government jobs."}</p>
          <div className="rw-search"><SkySearch lang={lang} /></div>
          {chips}
          <Suspense fallback={<span className="rw-sources" aria-hidden="true" />}><Sources hi={hi} /></Suspense>
        </div>
        {covers}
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
  const by = new Map<string, { name: string; logo?: string; n: number }>();
  for (const f of unpackFacets(await getFacetsPacked())) { const b = by.get(f.body_id); if (b) b.n += f.n; else by.set(f.body_id, { name: f.body, logo: LOGO[f.body_short] || LOGO[f.body], n: f.n }); }
  if (!by.size) return <span className="rw-sources" aria-hidden="true" />;
  // the biggest bodies that have a real logo: no stand-in seals
  const top = [...by.values()].filter((b) => b.logo).sort((a, b) => b.n - a.n).slice(0, 6);
  return (
    <Link className="rw-sources" href="/papers" aria-label={hi ? `सभी ${by.size} बोर्ड, यूनिवर्सिटी और परीक्षा संस्थाएँ देखें` : `See all ${by.size} boards, universities and exam bodies`}>
      {top.length > 0 && <span className="rw-seals" aria-hidden="true">{top.map((b) => <span key={b.name} className="rw-seal" title={b.name}><Pic src={b.logo} width={32} height={32} lost={b.name[0]} /></span>)}</span>}
      <span className="rw-src-l">{hi ? <><b>{by.size} बोर्ड, यूनिवर्सिटी और परीक्षाओं</b> के पेपर</> : <>Papers from <b>{by.size} boards, universities and exam bodies</b></>}</span>
      <span className="rw-src-s"><b>{hi ? `${by.size} बोर्ड और परीक्षाएँ` : `${by.size} boards & exams`}</b></span>
    </Link>);
}

// What students searched for this week (searchedThisWeek), then what they download most, then the biggest universities:
// one paper per board, so the row isn't all from one place, and another paper of that subject every day. A subject with
// no picture to show gives its place to the next one. Computers show as many of the seven as fit; tablets and phones three.
// D1: a week of searches read once a day; everything else comes from answers the site already keeps.
const COVERS = 7;
const coverPapers = unstable_cache(async (day: number) => {
  const [packed, asked, pop] = await Promise.all([getFacetsPacked(), searchedThisWeek(), popularSubjects()]);
  const facets = unpackFacets(packed); const bodyOf = new Map(facets.map((f) => [f.subject_id, f.body_id])), n = new Map<string, number>();
  for (const f of facets) n.set(f.body_id, (n.get(f.body_id) || 0) + f.n);
  const seen = new Set<string>(), out: Paper[] = [];
  for (const f of [...[...asked, ...pop.map((p) => p.s)].map((subject): Filters => ({ subject })), ...[...n].sort((a, b) => b[1] - a[1]).map(([body]): Filters => ({ body }))]) {
    const body = f.body || bodyOf.get(f.subject!); if (!body || seen.has(body)) continue;
    const items = (await searchPapers(f, 1, 12).catch(() => ({ items: [] as Paper[] }))).items.filter((p) => p.file_path);
    if (!items.length) continue;
    seen.add(body); out.push(items[day % items.length]); if (out.length === COVERS) break;
  }
  return out;
}, ["home-covers-v5"], { revalidate: 86400, tags: ["catalog"] });
async function Covers({ lang }: { lang: Lang }) {
  const hi = lang === "hi";
  const papers = await coverPapers(Math.floor((Date.now() + 19800e3) / 86400e3)).catch(() => []); // the day in India
  if (!papers.length) return <div className="rw-covers" aria-hidden="true" />;
  return (
    <nav className="rw-covers" aria-label={hi ? "स्टूडेंट्स जो पेपर ढूँढ रहे हैं" : "Papers students are looking for"}>
      {papers.map((p, i) => {
        const subject = loc(lang, p.subject, p.subject_hi);
        // a paper whose picture isn't drawn yet shows its header set in type
        const head = <span className="rw-cv-head"><b>{(p.body || p.body_short).toUpperCase()}</b><strong>{p.subject.toUpperCase()}</strong></span>;
        // a paper sheet, as in the design: a small top line, the real first page, then the subject and its course
        return (
          <CoverLink key={p.id} href={`/paper/${p.id}`} label={`${subject}, ${p.body_short || p.body} ${p.year}`}>
            <span className="rw-cv-top" aria-hidden="true"><span>{hi ? "प्रश्न पत्र" : "Question paper"}</span><span>{p.year}</span></span>
            <span className="rw-cv-pic"><PaperThumb id={p.id} wide first={i < 3} fallback={head} /></span>
            <span className="rw-cv-t"><b>{subject}</b><small>{[seal(p.body_short || p.body, 12), loc(lang, p.program, p.program_hi), p.variant].filter(Boolean).join(" · ")}</small></span>
          </CoverLink>);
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

// what's below the hero (placeholder: its outline)
function LowerHold() {
  return (
    <section className="rw-sec" aria-hidden="true"><div className="wrap">
      <div className="rw-sec-head"><span className="skl" style={{ width: "min(560px, 80%)", height: 34, borderRadius: 10 }} /></div>
      <div className="pk-cats">{[0, 1, 2, 3].map((i) => <div key={i} className="skl-card" style={{ height: 250 }} />)}</div>
    </div></section>);
}
async function HomeLower({ lang, hi }: { lang: Lang; hi: boolean }) {
  const [cats, packed, month, lbs, posts] = await Promise.all([getCategories(), getFacetsPacked(), getLeaderboard("month", 3), getLbSummary(), livePosts(3).catch(() => [])]);
  // a month nobody has shared in yet (its first days) falls back to all time
  const allTime = !month.length && lbs.students > 0;
  const top = allTime ? await getLeaderboard("all", 3) : month;
  const facets = unpackFacets(packed);
  const total = facets.reduce((a, f) => a + f.n, 0);
  // under each category tile: its three biggest boards / universities / exams by name
  const ex: Record<string, string> = {};
  for (const c of cats) {
    const by = new Map<string, number>(); const nm = new Map<string, string>();
    for (const f of facets) if (f.category_id === c.id) { by.set(f.body_id, (by.get(f.body_id) || 0) + f.n); nm.set(f.body_id, f.body_short || f.body); }
    if (by.size) ex[c.id] = [...by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => seal(nm.get(id)!, 12)).join(", ");
  }
  // this month's top three, then open places (the first one is yours)
  const rows = [0, 1, 2].map((i) => top[i]);
  return (
    <>
      <section className="rw-sec" aria-labelledby="browse-h"><div className="wrap">
        <div className="rw-sec-head">
          <h2 id="browse-h">{hi ? <>कुछ ही टैप में अपना पेपर। <span>पहले चुनें कहाँ पढ़ते हैं, फिर बोर्ड, क्लास और विषय।</span></> : <>Find your paper in a few taps. <span>Pick where you study, then your board, class and subject.</span></>}</h2>
          <Link className="rw-link" href="/papers">{hi ? `सभी ${total.toLocaleString("en-IN")} पेपर देखें` : `See all ${total.toLocaleString("en-IN")} papers`}</Link>
        </div>
        <StepPicker cats={cats} lang={lang} ex={ex} />
        <RequestPaper lang={lang} band />
      </div></section>

      <RecentStrip lang={lang} />

      <section className="rw-sec" aria-labelledby="comm-h"><div className="wrap">
        <div className="rw-sec-head">
          <h2 id="comm-h">{hi ? <>यहाँ का हर पेपर किसी स्टूडेंट ने शेयर किया है। <span>अगले बैच के लिए अपना जोड़ें।</span></> : <>Every paper here was shared by a student. <span>Add yours for next year&apos;s batch.</span></>}</h2>
        </div>
        <div className="rw-grid-2">
          <article className="rw-card rw-pane">
            <h3>{hi ? "पिछले साल का पेपर अपलोड करें" : <>Upload last year&apos;s paper</>}</h3>
            <p>{hi ? "फ़ोटो या PDF, किसी भी फ़ोन से। हम उसे सही बोर्ड, विषय और साल में रखते हैं, आपके नाम के साथ।" : "Photos or a PDF from any phone. We file it under the right board, subject and year, with your name on it."}</p>
            <ol className="rw-ui rw-steps" aria-label={hi ? "अपलोड कैसे होता है" : "How uploading works"}>
              <li className="done"><span className="n">1</span>{hi ? "हर पेज की फ़ोटो लें, या PDF चुनें" : "Take photos of each page, or pick the PDF"}</li>
              <li><span className="n">2</span>{hi ? "हम एक-दो दिन में जाँचकर रख देते हैं" : "We check it and file it in a day or two"}</li>
              <li><span className="n">3</span>{hi ? "पेपर लाइव होता है, आपके नाम से" : "It goes live, credited to you"}</li>
            </ol>
            <div className="rw-actions"><Link className="rw-btn ink" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link><ShareButton data={SITE_SHARE} hi={hi} className="rw-btn line">{hi ? "Rewind शेयर करें" : "Share Rewind"}</ShareButton></div>
          </article>
          <article className="rw-card rw-pane">
            <h3>{hi ? "पेपर हीरो लीडरबोर्ड" : "Paper Hero leaderboard"}</h3>
            <p>{hi ? "हर अप्रूव्ड अपलोड एक पॉइंट है। बोर्ड हर महीने की 1 तारीख को नया शुरू होता है, तो इस महीने कोई भी टॉप कर सकता है।" : "Every approved upload is one point. The board starts fresh on the 1st of every month, so anyone can top it this month."}
              {lbs.students >= 10 && (hi ? ` अब तक ${lbs.students} स्टूडेंट्स ने ${lbs.papers} पेपर शेयर किए।` : ` So far ${lbs.students} students have shared ${lbs.papers} papers.`)}</p>
            <LbPodium rows={rows} hi={hi} mini label={allTime ? (hi ? "अब तक के टॉप तीन" : "Top three so far") : hi ? "इस महीने के टॉप तीन" : "This month's top three"} />
            <div className="rw-actions"><Link className="rw-btn line" href={`/leaderboard?p=${allTime ? "all" : "month"}`}>{hi ? "लीडरबोर्ड देखें" : "See the leaderboard"}</Link></div>
          </article>
        </div>
      </div></section>

      {posts.length > 0 && <section className="rw-sec" aria-labelledby="blog-h"><div className="wrap">
        <div className="rw-sec-head">
          <h2 id="blog-h">{hi ? <>ब्लॉग से। <span>AI से पढ़ाई, परीक्षा की खबरें और पढ़ने के तरीके।</span></> : <>From the blog. <span>Studying with AI, exam news and study skills.</span></>}</h2>
          <Link className="rw-link" href="/blog">{hi ? "सभी लेख देखें" : "See all articles"}</Link>
        </div>
        <BlogCards list={posts} />
      </div></section>}

      <Suspense fallback={null}><Proof hi={hi} /></Suspense>

      {PLUS_ON && <section className="rw-sec"><div className="wrap">
        <div className="rw-request sup"><p><b>{hi ? "Rewind मुफ़्त है। इसे मुफ़्त रखने में मदद करें।" : "Rewind is free. Help keep it that way."}</b>{" "}
          {hi ? "एक स्टूडेंट इसे अकेले बनाता और चलाता है। आपका सपोर्ट सर्वर का खर्च उठाने में मदद करता है।" : "One student builds and runs it. Your support helps pay for the servers."}</p>
          <Link className="rw-btn ink" href="/plus?plan=month">{hi ? `₹${PLANS[0].price} से सपोर्ट करें` : `Support from ₹${PLANS[0].price}`}</Link></div>
      </div></section>}
    </>
  );
}

// what students say: how often a download was the right paper, the average of every rating (once ten have rated), and
// the words the owner picked from students who agreed to share them. Nothing shows until there's something real to show.
async function Proof({ hi }: { hi: boolean }) {
  const p = await getProof().catch((e) => { console.error("proof", (e as Error).message); return null; });
  if (!p || p.papers < 50) return null;
  const rated = p.ratings >= 10;
  return (
    <section className="rw-sec" aria-labelledby="proof-h"><div className="wrap">
      <div className="rw-sec-head">
        <h2 id="proof-h">{hi ? <>स्टूडेंट्स क्या कहते हैं। <span>सीधे उनके अपने फ़ीडबैक से।</span></> : <>What students say. <span>Straight from their own feedback.</span></>}</h2>
        <RateButton hi={hi} />
      </div>
      <div className="pf-grid">
        <div className="rw-card pf-num"><b>{Math.round(p.right * 100)}%</b><p>{hi ? "ने कहा कि सही पेपर मिला" : "said they got the right paper"}</p><small>{hi ? `${p.papers.toLocaleString("en-IN")} डाउनलोड पर पूछने के बाद` : `Asked after ${p.papers.toLocaleString("en-IN")} downloads`}</small></div>
        {rated && <div className="rw-card pf-num"><b>{p.stars.toFixed(1)}<Star on size={34} /></b><p>{hi ? "औसत रेटिंग" : "average rating"}</p><small>{hi ? `सभी ${p.ratings.toLocaleString("en-IN")} रेटिंग से` : `From all ${p.ratings.toLocaleString("en-IN")} ratings`}</small></div>}
        {p.words.map((w) => <figure key={w.id} className="rw-card pf-say">
          <span className="pf-stars" role="img" aria-label={hi ? `5 में से ${w.score} स्टार` : `${w.score} out of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} on={i <= w.score} size={18} />)}</span>
          <blockquote>{w.note}</blockquote><figcaption>{w.name === "A student" && hi ? "एक स्टूडेंट" : w.name}</figcaption></figure>)}
      </div>
    </div></section>);
}
