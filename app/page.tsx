import Link from "next/link";
import Rewi from "@/components/Rewi";
import Finder from "@/components/Finder";
import { BigSearch } from "@/components/ClientBits";
import { IWa } from "@/components/Icons";
import { getCategories, getFacets } from "@/lib/data";
import RequestPaper from "@/components/RequestPaper";
import { getLang } from "@/lib/lang";
import { DICT } from "@/lib/i18n";
import { SITE } from "@/lib/site";
import LeaderBanner from "@/components/LeaderBanner";
import { getLbSummary, getLeaderboard } from "@/lib/leaderboardServer";

export const dynamic = "force-dynamic";

export default async function Home() {
  const lang = getLang(); const t = DICT[lang]; const hi = lang === "hi";
  const [cats, facets, top, lbs] = await Promise.all([getCategories(), getFacets(), getLeaderboard("week", 1), getLbSummary()]);
  const total = facets.reduce((a, f) => a + f.n, 0);
  const share = `https://wa.me/?text=${encodeURIComponent(`Free previous year question papers: ${SITE.url}`)}`;
  const DL = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14" /></svg>;

  return (
    <main className="v6">
      <section className="v6-hero"><div className="wrap">
        <div className="l">
          <h1>{hi ? <>हर पिछले साल का पेपर, <em>आपके लिए ढूँढा हुआ।</em></> : <>Every previous year paper, <em>found for you.</em></>}</h1>
          <p className="sub">{hi ? "CBSE, GATE और यूनिवर्सिटी सेमेस्टर के पेपर। खोजें, खोलें और सेकंडों में डाउनलोड करें।" : "CBSE, GATE and university semester papers. Search, open and download in seconds."}</p>
          <BigSearch lang={lang} />
        </div>
        <div className="art"><Rewi name="hero" /></div>
      </div></section>

      <div className="wrap">
        <section className="v6-sec">
          <div className="v6-head"><div><span className="eyebrow">{hi ? "ब्राउज़" : "Browse"}</span><h2>{hi ? "श्रेणी से देखें" : "Browse by category"}</h2><p>{hi ? "जहाँ पढ़ते हैं वह चुनें, या चार स्टेप में सीधे अपने पेपर तक पहुँचें।" : "Pick where you study, or go straight to your paper in four steps."}</p></div>
            <Link className="v6-link" href="/papers">{hi ? `सभी ${total} पेपर देखें` : `See all ${total} papers`} →</Link></div>
          <div className="v6-finder"><Finder facets={facets} cats={cats} lang={lang} /></div>
          <div className="v6-req"><RequestPaper lang={lang} /></div>
        </section>
        <div className="v6-lb"><LeaderBanner lang={lang} top={top} sum={lbs} /></div>
      </div>

      <section className="v6-sec v6-soft"><div className="wrap">
        <div className="v6-head"><div><span className="eyebrow">{hi ? "स्टूडेंट्स Rewind क्यों इस्तेमाल करते हैं" : "Why students use Rewind"}</span><h2>{hi ? "रिवीज़न वीक के लिए सब कुछ, बिना रुकावट" : "Everything for revision week, nothing in the way"}</h2></div></div>
        <div className="v6-feats">
          <div className="feat" style={{ background: "#E0E7FF" }}><h3>{hi ? "हर साल, एक साथ" : "Every year, side by side"}</h3><p>{hi ? "विषय चुनें, हमारे पास जितने साल हैं सब एक साथ देखें।" : "Pick a subject, see every year we have at once."}</p>
            <div className="vis">{[["2025", "#1F6FD6", "#fff"], ["2024", "#E6F0FC", "#1F6FD6"], ["2023", "#E6F0FC", "#1F6FD6"]].map(([y, bg, fg]) => <div className="vrow" key={y}><span className="yy" style={{ background: bg, color: fg }}>{y}</span><span>Physics Theory<small>CBSE · Class 12</small></span><span className="d">{DL}</span></div>)}</div></div>
          <div className="feat" style={{ background: "#D1FADF" }}><h3>{hi ? "एक टैप में खुलता है" : "Opens in a tap"}</h3><p>{hi ? "फ़ोन पर पढ़ें, न ऐप न अकाउंट।" : "Read on your phone, no app or account needed."}</p>
            <div className="vis sheet"><b>SCIENCE</b><i>Class X</i><div className="rl"><span>Time: 3 hrs</span><span>M.M. 80</span></div><p>1. Which of the following is an example of a combination reaction?</p><p>2. A solution turns blue litmus red. Its pH is most likely:</p></div></div>
          <div className="feat" style={{ background: "#FCE7F6" }}><h3>{hi ? "क्लास के साथ शेयर करें" : "Share with your class"}</h3><p>{hi ? "WhatsApp ग्रुप में एक लिंक, हर साल अंदर।" : "One link to your WhatsApp group, every year inside."}</p>
            <div className="vis chat"><div className="b in">{hi ? "भाई GATE CSE का पेपर किसी के पास है?" : "bhai GATE CSE ka paper kisi ke paas hai?"}</div><div className="b out">{hi ? "ये लो, सारे साल हैं" : "ye le, saare years hain"}<span><IWa /> rewind · free PDF</span></div></div></div>
          <div className="feat" style={{ background: "#FEF0C7" }}><h3>{hi ? "एक पेपर लौटाएँ" : "Give back a paper"}</h3><p>{hi ? "पिछले साल का पेपर फ़ोटो लें, बाकी हम करेंगे।" : "Snap last year's paper. We clean and file it for you."}</p>
            <div className="vis"><div className="thumbs"><i /><i /><i className="add">+</i></div><div className="bar"><span /></div><b className="rd">{hi ? "पढ़ रहे हैं… CBSE · Science" : "Reading… CBSE · Science"}</b></div></div>
        </div>
      </div></section>

      <div className="wrap"><section className="v6-cta"><div><h2>{hi ? "पिछले साल का पेपर है? आपके जूनियर्स को चाहिए।" : "Got last year's paper? Your juniors need it."}</h2><p>{hi ? "फ़ोटो या PDF, कोई भी फ़ोन। हम साफ़ करके सही बोर्ड, विषय और साल में रखते हैं — आपके नाम के साथ।" : "Photos or a PDF, any phone works. We clean it up and file it under the right board, subject and year — credited to you."}</p></div>
        <div className="v6-cta-b"><Link className="btn v6-sun" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link><a className="btn wa" href={share} target="_blank" rel="noopener"><IWa />{t.waB}</a></div></section></div>
    </main>
  );
}
