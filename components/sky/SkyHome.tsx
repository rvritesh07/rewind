import { SITE_SHARE_TEXT, wa } from "@/lib/share";
import { RecentStrip } from "@/components/RecentStrip";
import Link from "next/link";
import { getFacetsPacked } from "@/lib/data";
import { unpackFacets } from "@/lib/facetPack";
import { getLang } from "@/lib/lang";
import { SITE } from "@/lib/site";
import { loc } from "@/lib/util";
import { getLbSummary, getLeaderboard } from "@/lib/leaderboardServer";
import { getCategories } from "@/lib/data";
import RequestPaper from "@/components/RequestPaper";
import { IWa } from "@/components/Icons";
import SkyScene from "./SkyScene";
import SkySearch from "./SkySearch";
import SkyFinder from "./SkyFinder";
import "./sky.css";

const PLANE_SVG = <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M4 30 60 8 44 56 32 40Z" fill="#fff" /><path d="M32 40 60 8 26 36Z" fill="#dbe7f6" /><path d="M26 36 32 40 30 50Z" fill="#b9cbe4" /></svg>;

// The "Rewind Sky" home page: live sky and meadow, a search window rising from the grass, and the four-step finder.
export default async function SkyHome({ calm = false }: { calm?: boolean }) {
  const lang = getLang(); const hi = lang === "hi";
  const [cats, packed, top, lbs] = await Promise.all([getCategories(), getFacetsPacked(), getLeaderboard("week", 1), getLbSummary()]);
  const facets = unpackFacets(packed);
  const total = facets.reduce((a, f) => a + f.n, 0);
  // most-used subjects (body + class + subject) for the quick picks
  const subj = new Map<string, { n: number; label: string; sub: string; href: string }>();
  for (const f of facets) {
    const k = `${f.body_id}|${f.program_id}|${f.subject_id}`; const cur = subj.get(k);
    if (cur) cur.n += f.n;
    else subj.set(k, { n: f.n, label: loc(lang, f.subject, f.subject_hi), sub: `${f.body_short} ${f.program}`, href: `/papers?body=${f.body_id}&program=${f.program_id}&subject=${f.subject_id}` });
  }
  const quick = [...subj.values()].sort((a, b) => b.n - a.n).slice(0, 4);
  const byYear = new Map<number, number>(); for (const f of facets) byYear.set(f.year, (byYear.get(f.year) || 0) + f.n);
  const years = [...byYear.entries()].sort((a, b) => a[0] - b[0]);
  const share = wa(SITE_SHARE_TEXT);
  const lead = top[0];

  return (
    <main className="sky-home">
      {calm ? <link rel="preload" as="image" href="/sky/boy-cut.avif" type="image/avif" fetchPriority="high" />
        : <>{["/sky/clouds.js", "/sky/meadow.js", "/sky/boyrig.js?v=2"].map((h) => <link key={h} rel="preload" as="script" href={h} />)}
            <link rel="preload" as="image" href="/sky/boy-cut.avif" type="image/avif" fetchPriority="high" /></>}
      <section className="sky-hero">
        <SkyScene calm={calm} />
        <div className="wrap sky-copy">
          <h1>{hi ? <>हर पिछले साल का पेपर,<br /><i>आपके लिए ढूँढा हुआ।</i></> : <>Every previous year paper,<br /><i>found for you.</i></>}</h1>
          <p>{hi ? "बोर्ड परीक्षा, प्रवेश परीक्षा, यूनिवर्सिटी सेमेस्टर और सरकारी नौकरी की परीक्षाओं के पेपर। खोजें, खोलें और सेकंडों में डाउनलोड करें।" : "Board exams, entrance tests, university semesters and government job exams. Search, open and download in seconds."}</p>
          <div className="sky-window">
            <SkySearch lang={lang} total={total} yearsFrom={years[0]?.[0]} yearsTo={years[years.length - 1]?.[0]} />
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

      <section className="sky-sec"><div className="wrap"><div className="sky-dusk">
        <canvas className="sky-meadow" data-profile="soft" data-mode="sunset" aria-hidden="true" />
        <span className="sky-eye">{hi ? "पेपर हीरो लीडरबोर्ड" : "Paper Hero leaderboard"}</span>
        <h2>{lead ? (hi ? <>इस हफ़्ते के पेपर हीरो: <i>{lead.name}</i></> : <>This week&apos;s Paper Hero: <i>{lead.name}</i></>) : (hi ? <>इस हफ़्ते के <i>पहले</i> पेपर हीरो बनें</> : <>Be this week&apos;s <i>first</i> Paper Hero</>)}</h2>
        <p>{lead ? (hi ? `${lead.papers} पेपर इस हफ़्ते शेयर किए। आपके एक पेपर से भी जूनियर्स की मदद होती है।` : `${lead.papers} paper${lead.papers > 1 ? "s" : ""} shared this week. Every paper you add helps your juniors — get your name on the board.`)
          : (hi ? "हर अप्रूव्ड पेपर एक पॉइंट है। हफ़्ते की रैंकिंग हर सोमवार नई शुरू होती है।" : "Every approved paper you upload is one point. The weekly board starts fresh every Monday, so anyone can reach the top.")}</p>
        {lbs.students > 0 && <p className="sky-lbstat">{hi ? <>अब तक <b>{lbs.students}</b> स्टूडेंट्स ने <b>{lbs.papers}</b> पेपर शेयर किए</> : <>So far, <b>{lbs.students}</b> {lbs.students === 1 ? "student has" : "students have"} shared <b>{lbs.papers}</b> papers</>}</p>}
        <div className="sky-cta"><Link className="sky-btn w" href="/leaderboard">{hi ? "लीडरबोर्ड देखें" : "See the leaderboard"} →</Link></div>
      </div></div></section>

      <section className="wrap sky-why">
        <div className="sky-head"><div><span className="sky-eye">{hi ? "स्टूडेंट्स Rewind क्यों इस्तेमाल करते हैं" : "Why students use Rewind"}</span><h2>{hi ? <>रिवीज़न वीक के लिए सब कुछ, <i>बिना रुकावट</i></> : <>Everything for revision week, <i>nothing in the way</i></>}</h2></div></div>
        <div className="sky-bento">
          <div className="bx"><div className="vis">{[["2026", true], ["2025", false], ["2024", false]].map(([y, on]) => <div className="yrow" key={String(y)}><span className={`y${on ? " on" : ""}`}>{y}</span><span><b>{quick[0] ? quick[0].label : "Chemistry"}</b><small>{quick[0] ? quick[0].sub : ""}{hi ? " · सभी सेट" : " · every set"}</small></span><em>↓</em></div>)}</div>
            <h3>{hi ? "हर साल, एक साथ" : "Every year, side by side"}</h3><p>{hi ? "विषय चुनें, हमारे पास जितने साल हैं सब एक साथ देखें।" : "Pick a subject, see every year we have at once."}</p></div>
          <div className="bx"><div className="vis"><div className="phone"><div className="bar" /><b>CHEMISTRY</b><i>Class XII · Set 56/1/1</i><div className="ln" /><div className="ln s" /><div className="ln" /><div className="ln s" /><span className="tap">{hi ? "एक टैप में खुला" : "Opened in 1 tap"}</span></div></div>
            <h3>{hi ? "एक टैप में खुलता है" : "Opens in a tap"}</h3><p>{hi ? "फ़ोन पर पढ़ें, न ऐप न अकाउंट।" : "Read on your phone, no app or account needed."}</p></div>
          <div className="bx"><div className="vis"><div className="chat"><div className="b in">{hi ? "भाई CBSE 12 केमिस्ट्री के पेपर हैं?" : "anyone has CBSE 12 chem papers?"}</div><div className="b out"><span className="lp"><span className="th" /><span><b>Chemistry · CBSE Class 12</b><small>rewind · free PDF</small></span></span>{hi ? "सारे साल यहाँ" : "all years here"}</div></div></div>
            <h3>{hi ? "क्लास के साथ शेयर करें" : "Share with your class"}</h3><p>{hi ? "WhatsApp ग्रुप में एक लिंक, हर साल अंदर।" : "One link to your WhatsApp group, every year inside."}</p></div>
          <div className="bx"><div className="vis"><div className="upl"><div className="thumbs"><i /><i /><i /><i className="add">+</i></div><div className="prog"><span /></div><small>{hi ? "फ़ोटो पढ़ रहे हैं…" : "Reading your photos…"}</small></div></div>
            <h3>{hi ? "एक पेपर लौटाएँ" : "Give back a paper"}</h3><p>{hi ? "पिछले साल का पेपर फ़ोटो लें, बाकी हम करेंगे।" : "Snap last year's paper. We clean and file it for you."}</p></div>
        </div>
      </section>

      <section className="wrap"><div className="sky-takeoff">
        <span className="sky-eye">{hi ? "योगदान" : "Contribute"}</span>
        <h2>{hi ? <>पिछले साल का पेपर जूनियर्स तक <i>उड़ा दें</i>।</> : <>Send last year&apos;s paper <i>flying</i> to your juniors.</>}</h2>
        <p>{hi ? "फ़ोटो या PDF, कोई भी फ़ोन। हम साफ़ करके सही बोर्ड, विषय और साल में रखते हैं — आपके नाम के साथ।" : "Photos or a PDF, any phone works. We clean it up and file it under the right board, subject and year — credited to you."}</p>
        <div className="sky-cta"><Link className="sky-btn w" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link><a className="sky-btn wa" href={share} target="_blank" rel="noopener"><IWa />{hi ? "WhatsApp पर शेयर करें" : "Share on WhatsApp"}</a></div>
        <div className="sky-bigplane">{PLANE_SVG}</div>
      </div></section>
    </main>
  );
}
