import Link from "next/link";
import Finder from "@/components/Finder";
import YearMatrix from "@/components/YearMatrix";
import { BigSearch } from "@/components/ClientBits";
import { IWa } from "@/components/Icons";
import { getCategories, getFacets, getRecent, getTopContributors } from "@/lib/data";
import RequestPaper from "@/components/RequestPaper";
import { getLang } from "@/lib/lang";
import { DICT } from "@/lib/i18n";
import { bodyLabel, loc, fmtSize } from "@/lib/util";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

const CAT: Record<string, { k: string; icon: JSX.Element }> = {
  school: { k: "school", icon: <path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z" /> },
  entrance: { k: "entrance", icon: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" /></> },
  university: { k: "university", icon: <path d="M2 9.5 12 5l10 4.5L12 14zM6 11.5v4.5c0 1.6 2.7 3 6 3s6-1.4 6-3v-4.5" /> },
  govt: { k: "govt", icon: <path d="M3 20.5h18M4.5 9.5h15M12 3.5l8.5 4.5h-17zM6.5 10v8M10 10v8M14 10v8M17.5 10v8" /> },
};
const catKey = (id: string) => (CAT[id] ? id : id.startsWith("univ") ? "university" : id.startsWith("entr") ? "entrance" : id.startsWith("gov") ? "govt" : "school");

export default async function Home() {
  const lang = getLang(); const t = DICT[lang]; const hi = lang === "hi";
  const [cats, facets, pool, top] = await Promise.all([getCategories(), getFacets(), getRecent(6), getTopContributors(8)]);
  const total = facets.reduce((a, f) => a + f.n, 0);
  // Bodies per category, ranked by papers.
  const bodies = new Map<string, { id: string; label: string; cat: string; n: number }>();
  for (const f of facets) { const b = bodies.get(f.body_id); b ? (b.n += f.n) : bodies.set(f.body_id, { id: f.body_id, label: bodyLabel(lang, f), cat: f.category_id, n: f.n }); }
  const byCat = (cid: string) => [...bodies.values()].filter((b) => b.cat === cid).sort((a, b) => b.n - a.n);
  const subjects = new Set(facets.map((f) => f.subject_id)).size;
  const now = new Date().getFullYear(); const yrs = facets.map((f) => f.year).filter((y) => y >= 1990 && y <= now); const yMin = yrs.length ? Math.min(...yrs) : 0, yMax = yrs.length ? Math.max(...yrs) : 0;
  const share = `https://wa.me/?text=${encodeURIComponent(`Free previous year question papers: ${SITE.url}`)}`;
  const popular = [...bodies.values()].sort((a, b) => b.n - a.n).slice(0, 4);

  return (
    <main className="v3">
      <section className="v3-hero"><div className="wrap">
        <div className="v3-hero-l">
          <span className="v3-caps red">{hi ? `मुफ़्त · बिना साइन-अप · ${total} पेपर` : `Free · no sign-up · ${total} papers and counting`}</span>
          <h1>{hi ? <>पुराने पेपर,<br /><em>हर साल के</em>, मुफ़्त।</> : <>Past papers,<br /><em>every year</em>, free.</>}</h1>
          <p className="v3-lede">{hi ? "बोर्ड, प्रवेश परीक्षा और यूनिवर्सिटी सेमेस्टर के पेपर। विषय से खोजें, एक टैप में खोलें, बिना अकाउंट डाउनलोड करें।" : "School boards, entrance exams and university semesters. Search by subject, open it in a tap, download without an account."}</p>
          <BigSearch lang={lang} />
          {popular.length > 0 && <div className="v3-popular"><span>{hi ? "लोकप्रिय:" : "Popular:"}</span>{popular.map((b) => <Link key={b.id} href={`/papers?body=${b.id}`}>{b.label}</Link>)}</div>}
        </div>
        {pool.length > 0 && <div className="v3-register">
          <div className="hd"><span className="v3-caps"><i />{hi ? "अभी जोड़े गए" : "Just added"}</span><span className="v3-mono">{hi ? "हर सुबह अपडेट" : "Updated every morning"}</span></div>
          {pool.slice(0, 5).map((p) => (
            <Link key={p.id} href={`/paper/${p.id}`} className="row"><span className="y">{p.year}</span>
              <span className="c"><span className="v3-caps">{bodyLabel(lang, p)} · {loc(lang, p.program, p.program_hi)}</span><b>{loc(lang, p.subject, p.subject_hi)}</b><small>{[p.variant, fmtSize(p.file_size)].filter(Boolean).join(" · ")}</small></span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></Link>
          ))}
          <Link href="/papers" className="ft">{hi ? `सभी ${total} पेपर देखें` : `See all ${total} papers`} →</Link>
        </div>}
      </div></section>

      <div className="wrap">
        <div className="v3-stats">
          <div><b style={{ color: "var(--c-school)" }}>{total}</b><span>{hi ? "पेपर, सब मुफ़्त" : "papers, every one free"}</span></div>
          <div><b style={{ color: "var(--c-university)" }}>{bodies.size}</b><span>{hi ? "बोर्ड और यूनिवर्सिटी" : "boards & universities"}</span></div>
          <div><b style={{ color: "var(--c-entrance)" }}>{subjects}</b><span>{hi ? "विषय" : "subjects"}</span></div>
          <div><b style={{ color: "var(--c-govt)" }}>{yMin}–{yMax}</b><span>{hi ? "साल" : "years covered"}</span></div>
        </div>

        <section className="v3-sec">
          <SecHead letter="A" title={hi ? "पूरा संग्रह देखें" : "Browse the archive"} right={`${bodies.size} ${hi ? "स्रोत" : "sources"} · ${total} ${t.papers}`} sub={hi ? "हर लिस्ट में सिर्फ़ वही है जो हमारे पास है। कुछ भी खाली नहीं खुलेगा।" : "Every list only shows what we actually have. Nothing behind a click turns out empty."} />
          <div className="v3-cats">{cats.map((c) => { const k = catKey(c.id); const list = byCat(c.id); const n = list.reduce((a, b) => a + b.n, 0); return (
            <div key={c.id} className="v3-cat" style={{ ["--c" as string]: `var(--c-${k})`, ["--t" as string]: `var(--tint-${k})` }}>
              <div className="h"><span className="ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{CAT[k].icon}</svg></span><b>{loc(lang, c.name, c.name_hi)}</b><span className="n">{n || "—"}</span></div>
              {list.length ? list.slice(0, 4).map((b) => <Link key={b.id} href={`/papers?body=${b.id}`} className="ix"><span>{b.label}</span><i /><span className="v3-mono">{b.n}</span></Link>)
                : <div className="ix muted"><span>{hi ? "जल्द आ रहा है" : "Coming soon"}</span><i /><span className="v3-mono">{hi ? "जल्द" : "soon"}</span></div>}
              <Link className="more" href={`/papers?category=${c.id}`}>{list.length ? (hi ? "सभी देखें" : `All ${loc(lang, c.name, c.name_hi).toLowerCase()}`) : (hi ? "बताएँ कौन सी परीक्षा" : "Tell us which exam")} →</Link>
            </div>); })}</div>
          <div className="v3-finder"><h3>{t.find}</h3><p>{t.findSub}</p><Finder facets={facets} cats={cats} lang={lang} /></div>
        </section>

        {facets.length > 0 && <section className="v3-sec v3-rule">
          <SecHead letter="B" title={hi ? "तुरंत डाउनलोड" : "Quick download"} right={hi ? "साल पर टैप करें" : "Tap a year to download"} sub={hi ? "सबसे ज़्यादा खोले गए पेपर, टाइमटेबल की तरह। पंक्तियाँ विषय हैं, कॉलम साल।" : "The most-opened papers, as a timetable. Rows are subjects, columns are years."} />
          <YearMatrix facets={facets} lang={lang} />
        </section>}

        <section className="v3-sec v3-rule">
          <SecHead letter="C" title={hi ? "अपना पेपर नहीं मिला?" : "Can't find your paper?"} />
          <div className="v3-two">
            <div className="v3-card"><RequestPaper lang={lang} /></div>
            <div className="v3-card v3-wa"><span className="ic"><IWa /></span><div><b>{t.waH}</b><p>{t.waP}</p></div><a className="btn wa" href={share} target="_blank" rel="noopener"><IWa />{t.waB}</a></div>
          </div>
        </section>
      </div>

      <section className="v3-band"><div className="wrap">
        <div><span className="v3-caps red">{hi ? "सेक्शन D · योगदान" : "Section D · Contribute"}</span>
          <h2>{hi ? <>पिछले साल का पेपर है?<br />आपके जूनियर्स को चाहिए।</> : <>Got last year&apos;s paper?<br />Your juniors need it.</>}</h2>
          <p>{hi ? "फ़ोटो लें या PDF चुनें। हम उसे साफ़ करते हैं, धुंधला हो तो दोबारा टाइप करते हैं, और सही बोर्ड, विषय और साल में रखते हैं।" : "Snap a photo or pick the PDF. We clean it, retype it if it's blurry, and file it under the right board, subject and year — free for every student after you."}</p>
          <Link className="btn v3-sun" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link></div>
        <ol>{(hi ? [["फ़ोटो या PDF", "कोई भी फ़ोन चलेगा। कई पेज भी ठीक हैं।"], ["फ़ाइलिंग हम करेंगे", "बोर्ड, विषय, साल और सेट पेपर से पढ़ लिए जाते हैं।"], ["सबके लिए लाइव", "आपके नाम के साथ। न विज्ञापन, न पेवॉल।"]] : [["Photo or PDF", "Any phone camera works. Multiple pages are fine."], ["We do the filing", "Board, subject, year and set are read off the paper."], ["It's live for everyone", "Credited to you, if you like. No ads, no paywall."]]).map(([a, b], i) => <li key={a}><span>0{i + 1}</span><div><b>{a}</b><small>{b}</small></div></li>)}</ol>
      </div></section>

      {top.length > 0 && <div className="wrap"><section className="v3-sec">
        <SecHead letter="E" title={hi ? "पेपर शेयर करने वाले हीरो" : "Top contributors"} sub={hi ? "इन स्टूडेंट्स ने अपने पेपर सबके लिए शेयर किए। शुक्रिया!" : "Students who shared their papers with everyone. Thank you!"} />
        <ol className="topc">{top.map((c, i) => <li key={c.name + i}><span className="topc-r">{i + 1}</span><span className="topc-av">{c.name[0]}</span><b>{c.name}</b><span className="topc-n">{c.papers} {hi ? "पेपर" : c.papers === 1 ? "paper" : "papers"}</span></li>)}</ol>
      </section></div>}
    </main>
  );
}

function SecHead({ letter, title, right, sub }: { letter: string; title: string; right?: string; sub?: string }) {
  return (
    <div className="v3-sh"><div className="top"><div><span className="v3-caps red">Section {letter}</span><h2>{title}</h2></div><i />{right && <span className="v3-mono">{right}</span>}</div>{sub && <p>{sub}</p>}</div>
  );
}
