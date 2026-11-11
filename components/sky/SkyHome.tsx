import Link from "next/link";
import { getFacets } from "@/lib/data";
import { getLang } from "@/lib/lang";
import { SITE } from "@/lib/site";
import { getLbSummary, getLeaderboard } from "@/lib/leaderboardServer";
import { getCategories } from "@/lib/data";
import RequestPaper from "@/components/RequestPaper";
import { IWa } from "@/components/Icons";
import SkyScene from "./SkyScene";
import SkySearch from "./SkySearch";
import SkyFinder from "./SkyFinder";
import "./sky.css";

// simple rounded line icons (Lucide paths) for the "why" rows
const ROW_ICON: Record<string, JSX.Element> = {
  years: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  phone: <><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M12 18h.01" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></>,
  upload: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5M12 3v12" /></>,
};
const RowIcon = ({ k }: { k: string }) => <span className="ri" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ROW_ICON[k]}</svg></span>;

// The "Rewind Sky" home page: live sky and meadow, a search window rising from the grass, and the four-step finder.
export default async function SkyHome() {
  const lang = getLang(); const hi = lang === "hi";
  const [cats, facets, top, lbs] = await Promise.all([getCategories(), getFacets(), getLeaderboard("week", 1), getLbSummary()]);
  const total = facets.reduce((a, f) => a + f.n, 0);
  const byYear = new Map<number, number>(); for (const f of facets) byYear.set(f.year, (byYear.get(f.year) || 0) + f.n);
  const years = [...byYear.entries()].sort((a, b) => a[0] - b[0]);
  const share = `https://wa.me/?text=${encodeURIComponent(`Free previous year question papers: ${SITE.url}`)}`;
  const lead = top[0];

  return (
    <main className="sky-home">
      {["/sky/clouds.js", "/sky/meadow.js", "/sky/boyrig.js"].map((h) => <link key={h} rel="preload" as="script" href={h} />)}
      <section className="sky-hero">
        <SkyScene />
        <div className="wrap sky-copy">
          <h1>{hi ? <>हर पिछले साल का पेपर,<br />आपके लिए ढूँढा हुआ।</> : <>Every previous year paper,<br />found for you.</>}</h1>
          <p>{hi ? "CBSE, GATE और यूनिवर्सिटी सेमेस्टर के पेपर। खोजें, खोलें और सेकंडों में डाउनलोड करें।" : "CBSE, GATE and university semester papers. Search, open and download in seconds."}</p>
          <div className="sky-window">
            <SkySearch lang={lang} total={total} yearsFrom={years[0]?.[0]} yearsTo={years[years.length - 1]?.[0]} />
          </div>
        </div>
      </section>

      <section className="sky-sec sky-browse"><div className="wrap">
        <div className="sky-head"><div><span className="sky-eye">{hi ? "ब्राउज़" : "Browse"}</span><h2>{hi ? <>चार टैप में अपना पेपर</> : <>Find your paper in four taps</>}</h2></div>
          <Link className="sky-link" href="/papers">{hi ? `सभी ${total.toLocaleString("en-IN")} पेपर देखें` : `See all ${total.toLocaleString("en-IN")} papers`} →</Link></div>
        <SkyFinder facets={facets} cats={cats} lang={lang} />
        <div className="sky-req"><RequestPaper lang={lang} /></div>
      </div></section>

      <section className="sky-sec"><div className="wrap"><div className="sky-dusk">
        <span className="sky-eye">{hi ? "पेपर हीरो लीडरबोर्ड" : "Paper Hero leaderboard"}</span>
        <h2>{lead ? (hi ? <>इस हफ़्ते के पेपर हीरो: {lead.name}</> : <>This week&apos;s Paper Hero: {lead.name}</>) : (hi ? <>इस हफ़्ते के पहले पेपर हीरो बनें</> : <>Be this week&apos;s first Paper Hero</>)}</h2>
        <p>{lead ? (hi ? `${lead.papers} पेपर इस हफ़्ते शेयर किए। आपके एक पेपर से भी जूनियर्स की मदद होती है।` : `${lead.papers} paper${lead.papers > 1 ? "s" : ""} shared this week. Every paper you add helps your juniors — get your name on the board.`)
          : (hi ? "हर अप्रूव्ड पेपर एक पॉइंट है। हफ़्ते की रैंकिंग हर सोमवार नई शुरू होती है।" : "Every approved paper you upload is one point. The weekly board starts fresh every Monday, so anyone can reach the top.")}</p>
        {lbs.students > 0 && <p className="sky-lbstat"><b>{lbs.students}</b> {hi ? "स्टूडेंट्स ने शेयर किया" : lbs.students === 1 ? "student has shared" : "students have shared"} · <b>{lbs.papers}</b> {hi ? "पेपर" : "papers"}</p>}
        <div className="sky-cta"><Link className="sky-btn w" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link><Link className="sky-btn ghost" href="/leaderboard">{hi ? "लीडरबोर्ड देखें" : "See the leaderboard"} →</Link></div>
      </div></div></section>

      <section className="wrap sky-why">
        <div className="sky-head"><div><span className="sky-eye">{hi ? "स्टूडेंट्स Rewind क्यों इस्तेमाल करते हैं" : "Why students use Rewind"}</span><h2>{hi ? <>रिवीज़न वीक के लिए सब कुछ, बिना रुकावट</> : <>Everything for revision week, nothing in the way</>}</h2></div></div>
        <ul className="sky-rows">
          {([
            ["years", hi ? "हर साल, एक साथ" : "Every year, side by side", hi ? "विषय चुनें, हमारे पास जितने साल हैं सब एक साथ देखें।" : "Pick a subject, see every year we have at once."],
            ["phone", hi ? "एक टैप में खुलता है" : "Opens in a tap", hi ? "फ़ोन पर पढ़ें, न ऐप न अकाउंट।" : "Read on your phone, no app or account needed."],
            ["share", hi ? "क्लास के साथ शेयर करें" : "Share with your class", hi ? "WhatsApp ग्रुप में एक लिंक, हर साल अंदर।" : "One link to your WhatsApp group, every year inside."],
            ["upload", hi ? "एक पेपर लौटाएँ" : "Give back a paper", hi ? "पिछले साल का पेपर फ़ोटो लें, बाकी हम करेंगे।" : "Snap last year's paper. We clean and file it for you."],
          ] as const).map(([k, t, d]) => <li key={k}><RowIcon k={k} /><div><h3>{t}</h3><p>{d}</p></div></li>)}
        </ul>
      </section>

      <section className="wrap"><div className="sky-takeoff">
        <span className="sky-eye">{hi ? "योगदान" : "Contribute"}</span>
        <h2>{hi ? <>पिछले साल का पेपर जूनियर्स तक पहुँचाएँ।</> : <>Pass last year&apos;s paper on to your juniors.</>}</h2>
        <p>{hi ? "फ़ोटो या PDF, कोई भी फ़ोन। हम साफ़ करके सही बोर्ड, विषय और साल में रखते हैं — आपके नाम के साथ।" : "Photos or a PDF, any phone works. We clean it up and file it under the right board, subject and year — credited to you."}</p>
        <div className="sky-cta"><Link className="sky-btn w" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link><a className="sky-btn wa" href={share} target="_blank" rel="noopener"><IWa />{hi ? "WhatsApp पर शेयर करें" : "Share on WhatsApp"}</a></div>
      </div></section>
    </main>
  );
}
