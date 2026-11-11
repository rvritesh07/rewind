import Link from "next/link";
import { getFacets, getRecent } from "@/lib/data";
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
import SkyYears from "./SkyYears";
import "./sky.css";

const PLANE = <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M4 30 60 8 44 56 32 40Z" fill="#fff" /><path d="M32 40 60 8 26 36Z" fill="#dbe7f6" /><path d="M26 36 32 40 30 50Z" fill="#b9cbe4" /></svg>;

// The "Rewind Sky" home page: live sky and meadow, a search window rising from the grass, and the four-step finder.
export default async function SkyHome() {
  const lang = getLang(); const hi = lang === "hi";
  const [cats, facets, recent, top, lbs] = await Promise.all([getCategories(), getFacets(), getRecent(3).catch(() => []), getLeaderboard("week", 1), getLbSummary()]);
  const total = facets.reduce((a, f) => a + f.n, 0);
  // most-used subjects (body + class + subject) for the quick picks
  const subj = new Map<string, { n: number; label: string; href: string }>();
  for (const f of facets) {
    const k = `${f.body_id}|${f.program_id}|${f.subject_id}`; const cur = subj.get(k);
    if (cur) cur.n += f.n;
    else subj.set(k, { n: f.n, label: `${f.body_short} ${f.program.replace(/^Class\s*/i, "")} ${loc(lang, f.subject, f.subject_hi)}`, href: `/papers?body=${f.body_id}&program=${f.program_id}&subject=${f.subject_id}` });
  }
  const quick = [...subj.values()].sort((a, b) => b.n - a.n).slice(0, 4);
  const byYear = new Map<number, number>(); for (const f of facets) byYear.set(f.year, (byYear.get(f.year) || 0) + f.n);
  const years = [...byYear.entries()].sort((a, b) => a[0] - b[0]);
  const share = `https://wa.me/?text=${encodeURIComponent(`Free previous year question papers: ${SITE.url}`)}`;
  const lead = top[0];
  const planeSpots = [{ l: "9%", t: "30%", d: "13s", dx: "46px", dy: "-18px", tl: "110px", ta: "10deg" }, { l: "77%", t: "20%", d: "16s", dx: "-30px", dy: "12px", tl: "140px", ta: "-6deg" }, { l: "85%", t: "50%", d: "11s", dx: "-20px", dy: "-10px", tl: "90px", ta: "4deg" }];

  return (
    <main className="sky-home">
      <section className="sky-hero">
        <SkyScene />
        <div className="sky-planes" aria-label={hi ? "हाल में जुड़े पेपर" : "Recently added papers"}>
          {recent.slice(0, 3).map((p, i) => { const s = planeSpots[i]; return (
            <Link key={p.id} href={`/paper/${p.id}`} className={`sky-plane p${i + 1}`} style={{ left: s.l, top: s.t, ["--d" as string]: s.d, ["--dx" as string]: s.dx, ["--dy" as string]: s.dy, ["--tl" as string]: s.tl, ["--ta" as string]: s.ta }}>
              <i className="trail" />{PLANE}<span>{p.body_short} {p.program.replace(/^Class\s*/i, "")} · {loc(lang, p.subject, p.subject_hi)} · {p.year}</span>
            </Link>); })}
        </div>
        <div className="wrap sky-copy">
          <h1>{hi ? <>हर पिछले साल का पेपर,<br /><i>आपके लिए ढूँढा हुआ।</i></> : <>Every previous year paper,<br /><i>found for you.</i></>}</h1>
          <p>{hi ? "CBSE, GATE और यूनिवर्सिटी सेमेस्टर के पेपर। खोजें, खोलें और सेकंडों में डाउनलोड करें।" : "CBSE, GATE and university semester papers. Search, open and download in seconds."}</p>
          <Link className="sky-pill" href="/papers">{hi ? "सभी पेपर देखें" : "Browse all papers"} <small>{hi ? "— मुफ़्त" : "— it's free"}</small></Link>
          <div className="sky-window">
            <SkySearch lang={lang} total={total} yearsFrom={years[0]?.[0]} yearsTo={years[years.length - 1]?.[0]} />
            <div className="sky-quick">{quick.map((q) => <Link key={q.href} href={q.href}>{q.label}</Link>)}</div>
          </div>
        </div>
      </section>

      <section className="sky-sec sky-browse"><div className="wrap">
        <div className="sky-head"><div><span className="sky-eye">{hi ? "ब्राउज़" : "Browse"}</span><h2>{hi ? <>चार टैप में <i>अपना पेपर</i></> : <>Find your paper in <i>four taps</i></>}</h2><p>{hi ? "पहले चुनें कहाँ पढ़ते हैं, फिर बोर्ड, क्लास और विषय।" : "Pick where you study, then your board, class and subject."}</p></div>
          <Link className="sky-link" href="/papers">{hi ? `सभी ${total.toLocaleString("en-IN")} पेपर देखें` : `See all ${total.toLocaleString("en-IN")} papers`} →</Link></div>
        <SkyFinder facets={facets} cats={cats} lang={lang} />
        <div className="sky-req"><RequestPaper lang={lang} /></div>
      </div></section>

      <section className="wrap"><SkyYears years={years} total={total} lang={lang} /></section>

      <section className="sky-sec"><div className="wrap"><div className="sky-dusk">
        <canvas className="sky-meadow" data-profile="soft" data-mode="sunset" aria-hidden="true" />
        <span className="sky-eye">🏆 {hi ? "पेपर हीरो लीडरबोर्ड" : "Paper Hero leaderboard"}</span>
        <h2>{lead ? (hi ? <>इस हफ़्ते के पेपर हीरो: <i>{lead.name}</i></> : <>This week&apos;s Paper Hero: <i>{lead.name}</i></>) : (hi ? <>इस हफ़्ते के <i>पहले</i> पेपर हीरो बनें</> : <>Be this week&apos;s <i>first</i> Paper Hero</>)}</h2>
        <p>{lead ? (hi ? `${lead.papers} पेपर इस हफ़्ते शेयर किए। आपके एक पेपर से भी जूनियर्स की मदद होती है।` : `${lead.papers} paper${lead.papers > 1 ? "s" : ""} shared this week. Every paper you add helps your juniors — get your name on the board.`)
          : (hi ? "हर अप्रूव्ड पेपर एक पॉइंट है। हफ़्ते की रैंकिंग हर सोमवार नई शुरू होती है।" : "Every approved paper you upload is one point. The weekly board starts fresh every Monday, so anyone can reach the top.")}</p>
        {lbs.students > 0 && <p className="sky-lbstat"><b>{lbs.students}</b> {hi ? "स्टूडेंट्स ने शेयर किया" : lbs.students === 1 ? "student has shared" : "students have shared"} · <b>{lbs.papers}</b> {hi ? "पेपर" : "papers"}</p>}
        <div className="sky-cta"><Link className="sky-btn w" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link><Link className="sky-btn ghost" href="/leaderboard">{hi ? "लीडरबोर्ड देखें" : "See the leaderboard"} →</Link></div>
      </div></div></section>

      <section className="wrap sky-why">
        <div className="sky-head"><div><span className="sky-eye">{hi ? "स्टूडेंट्स Rewind क्यों इस्तेमाल करते हैं" : "Why students use Rewind"}</span><h2>{hi ? <>रिवीज़न वीक के लिए सब कुछ, <i>बिना रुकावट</i></> : <>Everything for revision week, <i>nothing in the way</i></>}</h2></div></div>
        <div className="sky-bento">
          <div className="bx"><div className="vis">{[["2026", true], ["2025", false], ["2024", false]].map(([y, on]) => <div className="yrow" key={String(y)}><span className={`y${on ? " on" : ""}`}>{y}</span><span><b>{quick[0] ? quick[0].label : "Chemistry"}</b><small>{hi ? "सभी सेट" : "Every set"}</small></span><em>↓</em></div>)}</div>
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
        <div className="sky-bigplane">{PLANE}</div>
      </div></section>
    </main>
  );
}
