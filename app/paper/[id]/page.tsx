import { paperShare } from "@/lib/share";
import { ldJson } from "@/lib/ld";
import ShareButton from "@/components/ShareButton";
import AiHelper from "@/components/AiHelper";
import AskRevi from "@/components/AskRevi";
import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound, permanentRedirect } from "next/navigation";
import { d1One } from "@/lib/d1";
import PaperCard from "@/components/PaperCard";
import LangSwitch from "@/components/LangSwitch";
import { PaperBar, SaveButton } from "@/components/ClientBits";
import PaperViews from "@/components/PaperViews";
import TrackView from "@/components/TrackView";
import { IDl } from "@/components/Icons";
import { getFacetsPacked, getPaper, getPaperContent, getUploader, searchPapers } from "@/lib/data";
import { fileUrl } from "@/lib/util";
import PdfPages, { OriginalButton } from "@/components/PdfPages";
import RepeatQs from "@/components/RepeatQs";
import { ScanDoc } from "@/components/PaperViews";
import AdSlot from "@/components/AdSlot";
import DownloadGate from "@/components/DownloadGate";
import PaperFeedback from "@/components/PaperFeedback";
import DownloadPdf from "@/components/DownloadPdf";
import { getLang } from "@/lib/lang";
import { DICT } from "@/lib/i18n";
import { bodyLabel, bodyProgram, classLabel, fmtSize, fullAndShort, loc, paperTitle, seal, shortOf, slug } from "@/lib/util";
import { SITE, donateOn } from "@/lib/site";
import { paperQuestions } from "@/lib/paperText";
import { listPaths } from "@/lib/listPath";
import { unpackFacets } from "@/lib/facetPack";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const params = await props.params;
  const p = await getPaper(params.id);
  if (!p) return { title: "Paper not found", robots: { index: false, follow: true } }; // the page itself then shows "not found" (status stays 200 because pages stream)
  // the short name students type comes first ("SKMU BCA …"); the full name follows, so both kinds of search match
  const sh = shortOf(p);
  return { title: `${bodyProgram(sh || p.body, p.program, " ")} ${p.subject} ${p.year} Question Paper PDF${p.has_solutions ? " with Solutions" : ""}${sh ? ` – ${p.body}` : ""}`,
    description: `Free PDF of the ${fullAndShort(p)} ${p.program} ${p.subject} ${p.year} question paper${p.variant ? ` (${p.variant})` : ""}. Read it online or download it.`,
    alternates: { canonical: `/paper/${p.id}` },
    // the shared link's card: short and clean (the picture carries the rest)
    openGraph: { siteName: SITE.name, type: "website", locale: "en_IN", title: `${p.subject} ${p.year}`, description: `${p.body_short || p.body} · ${p.program} · Question paper, free PDF` } };
}

export default async function PaperPage(
  props: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string; dl?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const p = await getPaper(params.id);
  if (!p) {
    // a copy merged into another (scripts/dupes.ts): its address forwards to the paper kept. One read, only for papers not found.
    const m = /^[0-9a-f-]{36}$/.test(params.id) ? await d1One<{ to_id: string }>("SELECT to_id FROM paper_merges WHERE from_id = ?", [params.id]).catch(() => null) : null;
    if (m?.to_id) permanentRedirect(`/paper/${m.to_id}`);
    notFound();
  }
  const lang = await getLang();const t = DICT[lang];
  const P = listPaths(unpackFacets(await getFacetsPacked()));
  const toList = (ids: { body: string; program?: string }) => P.path(ids) || `/papers?body=${ids.body}${ids.program ? `&program=${ids.program}` : ""}`;
  const [ofSubject, uploader, sameYear] = await Promise.all([searchPapers({ subject: p.subject_id }, 1, 500).catch(() => ({ items: [], total: 0 })), getUploader(p.id), searchPapers({ program: p.program_id, year: p.year }, 1, 40).catch(() => ({ items: [], hasMore: false }))]);
  // the subject's papers, one per exam sitting, from the cached list: this one's other languages, and the sittings beside it
  const here = (r: { year: number; variant: string }) => r.year === p.year && r.variant === p.variant;
  const langs = ofSubject.items.find(here)?.langs, related = ofSubject.items.filter((r) => !here(r)), nSubject = Math.max(ofSubject.total || 0, related.length + 1);
  const same = (r: (typeof related)[number]) => r.langs?.find((x) => x.language === p.language)?.id ?? r.id; // another year opens in the language being read
  const [content, aiText] = await Promise.all([p.has_content ? getPaperContent(p.id) : null, p.has_content ? null : paperQuestions(p.id)]);
  // the questions as text below the paper, for search engines and screen readers, whenever the paper itself shows as a
  // PDF: our readers' list, or the typed-out version kept behind an original that's shown in front
  const qtext = aiText || (content?.show === "original" ? content.sections.flatMap((x) => x.questions).filter((q) => q.text?.trim()).slice(0, 80).map((q) => ({ n: q.n || "", text: q.text.trim() })) : null);
  const url = p.file_path ? fileUrl(p.file_path) : null;
  // every other paper of this subject, newest first; when a year has more than one paper (MCQ booklet, written paper,
  // Term I, a stream…) the chip says which one
  const short = (v: string) => v.replace(/^Main exam\s*/i, "").replace(/^\((.*)\)$/, "$1").replace(/^Objective \(Booklet A\)$/i, "MCQ").replace(/^Subjective$/i, "Written").replace(/^Compartmental exam$/i, "Compartment").replace(/^Practical exam$/i, "Practical").trim();
  const perYear = related.reduce((m, r) => m.set(r.year, (m.get(r.year) || 0) + 1), new Map<number, number>());
  const years = [...related].sort((a, b) => b.year - a.year || a.variant.localeCompare(b.variant)).slice(0, 40).map((r) => ({ id: same(r), label: perYear.get(r.year)! > 1 || r.year === p.year ? `${r.year}${short(r.variant) ? ` · ${short(r.variant)}` : ""}` : String(r.year) }));
  // one step back / forward in time: the nearest older and newer year of this subject
  const older = [...related].filter((r) => r.year < p.year).sort((a, b) => b.year - a.year)[0];
  const newer = [...related].filter((r) => r.year > p.year).sort((a, b) => a.year - b.year)[0];
  // below the paper: the other subjects of the same class and year (other years are already in the chips above)
  const seen = new Set([p.subject_id]);const others = sameYear.items.filter((r) => r.id !== p.id && !seen.has(r.subject_id) && seen.add(r.subject_id)).slice(0, 8);
  const hi = lang === "hi";
  // the subject's own list, and up to four more papers of it (newest first) for the grid below the paper
  const subjPath = P.path({ body: p.body_id, program: p.program_id, subject: p.subject_id });
  const more = [...related].sort((a, b) => b.year - a.year).slice(0, 4);
  const ys = [p.year, ...related.map((r) => r.year)], span = Math.min(...ys) === Math.max(...ys) ? String(p.year) : `${Math.min(...ys)}–${Math.max(...ys)}`;
  const report = `mailto:${SITE.support}?subject=${encodeURIComponent(`Problem with a paper: ${paperTitle(p)} (${p.variant})`)}&body=${encodeURIComponent(`Paper: ${SITE.url}/paper/${p.id}\n\nWhat's wrong (wrong year or subject, missing or blurry pages, wrong file…):\n`)}`;
  const dlBtn = (cls: string) => url
    ? <button type="button" className={`btn dl ${cls}`} data-dl={p.id}><IDl /><span>{t.download}{p.file_size && cls !== "sm" ? ` · ${fmtSize(p.file_size)}` : ""}</span></button>
    : <DownloadPdf id={p.id} name={slug(`${paperTitle(p)} ${p.variant}`)} label={<><IDl /><span>{t.download}</span></>} auto={cls !== "sm" && (searchParams.dl === "1" || searchParams.print === "1")} />;
  // who the file comes from, said plainly
  const source = p.has_content && content?.show !== "original" ? null : p.origin === "third_party" ? (hi ? "दूसरी वेबसाइट की कॉपी (स्कैन)" : "Copy from another website (scan)") : p.origin === "upload" ? (hi ? "एक स्टूडेंट ने शेयर किया" : "Shared by a student") : (hi ? "आधिकारिक (बोर्ड / यूनिवर्सिटी की वेबसाइट से)" : "Official (from the board / university website)");
  // for search engines: what this page is
  const ld = { "@context": "https://schema.org", "@type": "LearningResource", name: `${paperTitle(p)} Question Paper`, learningResourceType: "Question paper",
    educationalLevel: p.program, about: p.subject, inLanguage: p.language, datePublished: String(p.year), isAccessibleForFree: true,
    url: `${SITE.url}/paper/${p.id}`, provider: { "@type": "Organization", name: p.body },
    publisher: { "@type": "Organization", name: SITE.name, url: SITE.url } };
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: p.category, item: `${SITE.url}/papers?category=${p.category_id}` },
    { "@type": "ListItem", position: 2, name: fullAndShort(p), item: `${SITE.url}${toList({ body: p.body_id })}` },
    { "@type": "ListItem", position: 3, name: p.program, item: `${SITE.url}${toList({ body: p.body_id, program: p.program_id })}` },
    { "@type": "ListItem", position: 4, name: `${p.subject} ${p.year}` }] };
  const share = paperShare(paperTitle(p), `${SITE.url}/paper/${p.id}`);
  const SHR = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>;

  return (
    <main className="wrap rw-paper">
      <DownloadGate paper={p.id} file={!!url} lang={lang} />
      <PaperFeedback key={p.id} paper={p.id} lang={lang} share={share} next={older || newer ? { id: same(older || newer), year: (older || newer).year } : undefined} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson([ld, crumbs]) }} />
      <div className="rw-phead"><div><h1>{loc(lang, p.subject, p.subject_hi)}</h1><p>{[shortOf(p) || bodyLabel(lang, p), loc(lang, p.program, p.program_hi), p.variant, p.year, p.language].filter((x, k, a) => x && a.indexOf(x) === k).join(" · ")}</p>
        {uploader && <p className="rw-upby">{lang === "hi" ? `${uploader} ने शेयर किया` : `Shared by ${uploader}`}</p>}</div>
        <ShareButton data={share} hi={hi} className="rw-round" label={hi ? "शेयर करें" : "Share this paper"}>{SHR}</ShareButton></div>
      <TrackView id={p.id} title={`${loc(lang, p.subject, p.subject_hi)} ${p.year}`} sub={`${bodyLabel(lang, p)} · ${p.variant}`} b={p.body_id} g={p.program_id} l={classLabel(seal(p.body_short || p.body, 12), loc(lang, p.program, p.program_hi))} />
      {(older || newer) && <nav className="rw-ynav" aria-label={hi ? "दूसरे साल" : "Other years"}>
        {older && <Link className="rw-chip" href={`/paper/${same(older)}`} rel="prev">‹ {hi ? "पिछला" : "Older"}: <b>{older.year}</b></Link>}
        {newer && <Link className="rw-chip" href={`/paper/${same(newer)}`} rel="next">{hi ? "नया" : "Newer"}: <b>{newer.year}</b> ›</Link>}
      </nav>}
      <LangSwitch langs={langs} id={p.id} hi={hi} />
      <div className="rw-playout">
        {content && content.show === "original" && url ? (
          // retyped, but the original has no other website's mark: the original goes in front
          <div className="viewer has-pdf"><AdSlot spot="A" name="Above the paper" /><PdfPages src={url} title={`${paperTitle(p)} question paper`} hi={lang === "hi"} /><AdSlot spot="B" name="Below the paper" /></div>
        ) : content && content.show === "original" && content.scan?.length ? (
          <div className="viewer has-doc"><AdSlot spot="A" name="Above the paper" /><ScanDoc c={content} /><AdSlot spot="B" name="Below the paper" /></div>
        ) : content ? (
          <div className="viewer has-doc"><AdSlot spot="A" name="Above the paper" />
            {/* the retype in front; the pages it was typed from one tap away (not when they carry another website's mark) */}
            {!content.marks?.length && (url || content.scan?.length) ? <div className="pd-origbar"><OriginalButton src={url || undefined} scan={url ? undefined : content.scan} title={`${paperTitle(p)} question paper`} hi={lang === "hi"} /></div> : null}
            <PaperViews p={p} c={content} /><AdSlot spot="B" name="Below the paper" /></div>
        ) : url ? (
          <div className="viewer has-pdf">
            <AdSlot spot="A" name="Above the paper" />
            <PdfPages src={url} title={`${paperTitle(p)} question paper`} hi={lang === "hi"} />
            <AdSlot spot="B" name="Below the paper" />
          </div>
        ) : null}
        <aside className="rw-side"><div className="rw-card">
          {dlBtn("")}
          <ShareButton data={share} hi={hi} className="btn shr">{SHR}{hi ? "क्लास के साथ शेयर करें" : "Share with your class"}</ShareButton>
          <SaveButton id={p.id} lang={lang} big />
          <AskRevi label={hi ? "इस पेपर के बारे में Revi से पूछें" : "Ask Revi about this paper"} />
          <h3 className="rw-side-h">{t.details}</h3>
          <dl className="rw-facts">
            <div><dt>{t.exam}</dt><dd><Link href={toList({ body: p.body_id })}>{bodyLabel(lang, p)}</Link></dd></div>
            <div><dt>{t.level}</dt><dd>{loc(lang, p.program, p.program_hi)}</dd></div>
            <div><dt>{t.subject}</dt><dd>{subjPath ? <Link href={subjPath}>{loc(lang, p.subject, p.subject_hi)}</Link> : loc(lang, p.subject, p.subject_hi)}{p.subject_code ? ` (${p.subject_code})` : ""}</dd></div>
            <div><dt>{t.year}</dt><dd>{p.year}</dd></div><div><dt>{t.session}</dt><dd>{p.variant}</dd></div><div><dt>{t.language}</dt><dd>{p.language}</dd></div>
            {source && <div><dt>{hi ? "स्रोत" : "Source"}</dt><dd>{source}</dd></div>}
          </dl>
          {years.length > 0 && <><h3 className="rw-side-h">{t.other}</h3><div className="rw-chips sm">{years.map((r) => <Link key={r.id} className="rw-chip" href={`/paper/${r.id}`} prefetch={false}>{r.label}</Link>)}</div></>}
          <div className="rw-slinks">
            <Link href={`/removal#paper=${p.id}`}>{hi ? "यह पेपर आपका है? हटाने का अनुरोध करें" : "Own this paper? Request removal"}</Link>
            <a href={report}>{hi ? "इस पेपर में कोई गड़बड़ी? बताएँ" : "Something wrong with this paper? Tell us"}</a>
          </div>
          {donateOn() && <Link className="sp-nudge" href="/support">{hi ? <>Rewind हमेशा फ़्री है। <b>इसे चलाने में मदद करें</b></> : <>Rewind is free for everyone. <b>Help keep it running</b></>}</Link>}
        </div></aside>
      </div>
      <RepeatQs subject={p.subject_id} paper={p.id} years={[...new Set(ys)].sort((a, b) => a - b)} hi={hi} />
      {/* the paper in words, for search engines and screen readers: what it is, and (for a PDF) its questions as text */}
      <section className="rw-about ptext">
        <h2 className="rw-h-sm">{hi ? "इस पेपर के बारे में" : "About this paper"}</h2>
        <p>{hi
          ? `${fullAndShort(p)} ${loc(lang, p.program, p.program_hi)} ${loc(lang, p.subject, p.subject_hi)} का ${p.year} (${p.variant}) का प्रश्न पत्र। ऑनलाइन पढ़ें या PDF फ़्री में डाउनलोड करें।`
          : `${fullAndShort(p)} ${p.program} ${p.subject} question paper from the ${p.year} exam (${p.variant}). Read it online or download the PDF free.`}</p>
        {/* facts only this paper has, so its page doesn't read like every other paper's */}
        <p>{hi
          ? `${loc(lang, p.subject, p.subject_hi)}${p.subject_code ? ` (${p.subject_code})` : ""} का यह पेपर ${p.language} में है${p.file_size ? `, ${fmtSize(p.file_size)} की PDF` : ""}${p.memory_based ? `, जिसे छात्रों ने परीक्षा के बाद याद से लिखा` : ""}। Rewind पर ${fullAndShort(p)} ${loc(lang, p.program, p.program_hi)} ${loc(lang, p.subject, p.subject_hi)} के ${nSubject} पेपर हैं (${span})।`
          : `This ${p.subject}${p.subject_code ? ` (${p.subject_code})` : ""} paper is in ${p.language}${p.file_size ? `, a ${fmtSize(p.file_size)} PDF` : ""}${p.memory_based ? `, written from memory by students after the exam` : ""}. Rewind has ${nSubject} ${fullAndShort(p)} ${p.program} ${p.subject} paper${nSubject > 1 ? "s" : ""} (${span})${others.length ? `, and papers for other ${p.program} subjects from ${p.year}` : ""}.`}</p>
        {qtext && <details><summary>{hi ? `इस पेपर के सवाल (${qtext.length})` : `Questions in this paper (${qtext.length})`}</summary>
          {aiText && <p>{hi ? "इन्हें कंप्यूटर ने PDF से पढ़ा है, इसलिए कुछ शब्द ग़लत हो सकते हैं। सही शब्द PDF में देखें।" : "A computer read these from the PDF, so a few words may be wrong. Check the PDF for the exact words."}</p>}
          <ol>{qtext.map((q, i) => <li key={i}><b>{q.n ? `Q${q.n.replace(/^Q\.?\s*/i, "")}. ` : ""}</b>{q.text}</li>)}</ol></details>}
      </section>
      {more.length > 0 && <section className="rw-group"><div className="rw-row-head"><h2>{hi ? `${loc(lang, p.subject, p.subject_hi)} के और पेपर` : `More ${p.subject} papers`}</h2>
        {subjPath && <Link className="rw-link" href={subjPath}>{hi ? `सभी ${nSubject} देखें` : `See all ${nSubject}`}</Link>}</div>
        <div className="pgrid">{more.map((r, i) => <PaperCard key={r.id} p={r} i={i} lang={lang} known={{ body: true, program: true, subject: true }} />)}</div></section>}
      {others.length > 0 && <section className="rw-group"><div className="rw-row-head"><h2>{hi ? <>{loc(lang, p.program, p.program_hi)} {p.year} के दूसरे विषय</> : <>Other subjects · {loc(lang, p.program, p.program_hi)} {p.year}</>}</h2>
        <Link className="rw-link" href={`/papers?body=${p.body_id}&program=${p.program_id}&year=${p.year}`}>{hi ? "सब देखें" : "See all"}</Link></div>
        <div className="pgrid">{others.slice(0, 4).map((r, i) => <PaperCard key={r.id} p={r} i={i} lang={lang} known={{ body: true, program: true }} />)}</div></section>}
      <AiHelper paperId={p.id} lang={lang} label={`${paperTitle(p)}`} />
      <PaperBar label={hi ? "पेपर" : "Paper actions"}>
        {dlBtn("sm")}
        <SaveButton id={p.id} lang={lang} />
      </PaperBar>
    </main>
  );
}
