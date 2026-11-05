import Link from "next/link";
import Finder from "@/components/Finder";
import Shelf from "@/components/Shelf";
import PaperCard from "@/components/PaperCard";
import { BigSearch, ChatPlay } from "@/components/ClientBits";
import FlapWord from "@/components/FlapWord";
import UploadBanner from "@/components/UploadBanner";
import PaperDeck, { type DeckCard } from "@/components/PaperDeck";
import { IWa } from "@/components/Icons";
import { getCategories, getFacets, getRecent, getTopContributors } from "@/lib/data";
import RequestPaper from "@/components/RequestPaper";
import { getLang } from "@/lib/lang";
import { DICT } from "@/lib/i18n";
import { bodyLabel, loc } from "@/lib/util";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function Home() {
  const lang = getLang(); const t = DICT[lang];
  const [cats, facets, pool, top] = await Promise.all([getCategories(), getFacets(), getRecent(120), getTopContributors(8)]);
  const recent = pool.slice(0, 8);

  // Bodies ranked by number of papers (drives the cycling word, sheets and tiles).
  const bodies = new Map<string, { id: string; short: string; label: string; name: string; cat: string; n: number }>();
  for (const f of facets) { const b = bodies.get(f.body_id); b ? (b.n += f.n) : bodies.set(f.body_id, { id: f.body_id, short: loc(lang, f.body_short, f.body_hi), label: bodyLabel(lang, f), name: f.body, cat: f.category_id, n: f.n }); }
  const ranked = [...bodies.values()].sort((a, b) => b.n - a.n);
  const words = [...new Set(ranked.map((b) => b.cat === "universities" ? b.label.replace(/\s+University$/i, "") : b.label.split(/[\s/]+/)[0]).filter((w) => w && w.length <= 12))].slice(0, 5);
  const sample = recent[0];
  const share = `https://wa.me/?text=${encodeURIComponent(`Free previous year question papers: ${SITE.url}`)}`;
  const tint = (cid: string) => `var(--t-${["school", "entrance", "university", "govt"].includes(cid) ? cid : "school"})`;

  const ring = <svg className="ring" viewBox="0 0 120 60" preserveAspectRatio="none" aria-hidden="true"><path d="M8 34C6 16 40 5 70 6s46 12 44 26-30 24-60 23S10 50 12 30c2-10 14-17 26-20" /></svg>;
  const sheet = (cls: string, h: string, s: string, hl = false) => (
    <div className={`sheet2 ${cls}`}><div className="h">{h}</div><div className="s">{s}</div><div className="r"><span>Time: 3 hrs</span><span>M.M.</span></div>
      {[[90, 60], [95, 78, 40], [85, 66], [92, 84, 52], [80, 62]].map((w, n) => <div className="q" key={n}><b>{n + 1}.</b><span>{w.map((x, k) => <i key={k} style={{ width: `${x}%` }} />)}</span><em>[{[1, 2, 3, 5, 5][n]}]</em></div>)}
      {hl && <span className="hl" />}</div>
  );
  const top3 = recent.slice(0, 3);
  // Hero deck: one paper per university / exam first (newest first), then more, so every name gets a turn.
  const seen = new Set<string>(); const firsts = pool.filter((p) => !seen.has(p.body_id) && seen.add(p.body_id));
  const deck: DeckCard[] = [...firsts, ...pool.filter((p) => !firsts.includes(p))].slice(0, 8).map((p) => ({
    id: p.id, body: bodyLabel(lang, p), year: p.year, subject: loc(lang, p.subject, p.subject_hi), tint: tint(p.category_id),
    line: [loc(lang, p.program, p.program_hi), /^semester/i.test(p.variant || "") ? p.variant : null].filter(Boolean).join(" · "),
  }));
  const total = facets.reduce((a, f) => a + f.n, 0);
  const hi = lang === "hi";

  return (
    <main>
      <section className="hero2 hero3"><div className="wrap"><div>
        <h1 className="h3-h1">{hi ? <>हर पुराना पेपर,<br /><span className="h3-mk">एक ही जगह।</span></> : <>Every past paper,<br /><span className="h3-mk">all in one place.</span></>}</h1>
        <p className="lede">{t.lede}</p>
        <BigSearch lang={lang} />
      </div>
      <PaperDeck cards={deck} label={{ open: hi ? "पेपर खोलें" : "Open paper", avail: hi ? "उपलब्ध" : "Available" }} /></div></section>

      <div className="wrap">
        <section className="section" style={{ paddingTop: 28 }}><div className="sec-head"><div><h2>{t.find}</h2><p>{t.findSub}</p></div></div>
          <Finder facets={facets} cats={cats} lang={lang} />
          <div style={{ marginTop: 14 }}><RequestPaper lang={lang} /></div></section>

        <div className="section"><UploadBanner lang={lang} total={facets.reduce((a, f) => a + f.n, 0)} /></div>

        {top.length > 0 && <section className="section"><div className="sec-head"><div><h2>{hi ? "पेपर शेयर करने वाले हीरो" : "Top contributors"}</h2><p>{hi ? "इन स्टूडेंट्स ने अपने पेपर सबके लिए शेयर किए। शुक्रिया!" : "Students who shared their papers with everyone. Thank you!"}</p></div></div>
          <ol className="topc">{top.map((c, i) => <li key={c.name + i}><span className="topc-r">{i + 1}</span><span className="topc-av">{c.name[0]}</span><b>{c.name}</b><span className="topc-n">{c.papers} {hi ? "पेपर" : c.papers === 1 ? "paper" : "papers"}</span></li>)}</ol></section>}

        {facets.length > 0 && <section className="section"><div className="sec-head"><div><h2>{t.shelf}</h2><p>{t.shelfSub}</p></div></div><Shelf facets={facets} lang={lang} /></section>}

        {recent.length > 0 && <section className="section"><div className="sec-head"><div><h2>{t.recent}</h2></div><Link className="more" href="/papers">{t.seeAll} →</Link></div>
          <div className="grid">{recent.map((p, i) => <PaperCard key={p.id} p={p} i={i} lang={lang} />)}</div></section>}

        {ranked.length > 0 && <section className="section"><div className="sec-head"><div><h2>{t.exams}</h2></div></div>
          <div className="tiles2">{ranked.slice(0, 15).map((b) => (
            <Link key={b.id} href={`/papers?body=${b.id}`} className="t2"><span className="mono2" style={{ ["--t" as string]: tint(b.cat) }}>{b.short.slice(0, 4).toUpperCase()}</span><span><b>{b.label}</b><span className="n">{b.n} {t.papers}</span></span></Link>
          ))}</div></section>}


        <section className="section"><div className="waband"><div><h2>{t.waH}</h2><p>{t.waP}</p><a className="btn wa" href={share} target="_blank" rel="noopener"><IWa />{t.waB}</a></div>
          {sample && <ChatPlay>
            <span className="g">Class group</span>
            <div className="m in m1"><small>Aarav</small>{`bhai ${sample.body_short} ${sample.subject} ${sample.year} ka paper kisi ke paas hai?`}</div>
            <div className="m out m2">{t.chat2} 👇<span className="lk"><b>{bodyLabel(lang, sample)} {sample.program} {sample.subject} {sample.year} · PDF</b>{SITE.name.toLowerCase()} · free</span></div>
            <div className="m in m3"><small>Aarav</small>{t.chat3}</div>
          </ChatPlay>}</div></section>
      </div>
    </main>
  );
}

// One 2.5s slot per word: slide in, hold, slide out — then stay hidden until its turn comes round again.
function cycKeyframes(n: number) {
  const slot = 100 / n, f = (x: number) => +(x * slot).toFixed(3);
  return `@keyframes cy${n}{0%{opacity:1;transform:translateY(100%)}${f(0.12)}%,${f(0.88)}%{opacity:1;transform:none}${f(1)}%{opacity:1;transform:translateY(-110%)}${f(1) + 0.01}%,100%{opacity:0;transform:translateY(-110%)}}`;
}
