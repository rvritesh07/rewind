import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PaperCard from "@/components/PaperCard";
import { SaveButton } from "@/components/ClientBits";
import PaperViews from "@/components/PaperViews";
import TrackView from "@/components/TrackView";
import { IDl, IWa } from "@/components/Icons";
import { getPaper, getPaperContent, getRelated, getUploader } from "@/lib/data";
import { fileUrl } from "@/lib/supabase";
import PdfPages from "@/components/PdfPages";
import DownloadPdf from "@/components/DownloadPdf";
import { getLang } from "@/lib/lang";
import { DICT } from "@/lib/i18n";
import { bodyLabel, bodyProgram, fmtSize, loc, paperTitle, slug } from "@/lib/util";
import { SITE, donateOn } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const p = await getPaper(params.id);
  if (!p) return { title: "Paper not found" };
  return { title: `${paperTitle(p)} Question Paper PDF${p.has_solutions ? " with Solutions" : ""}`,
    description: `Download the ${p.body} ${p.program} ${p.subject} ${p.year} (${p.variant}) previous year question paper as a free PDF.`,
    alternates: { canonical: `/paper/${p.id}` } };
}

export default async function PaperPage({ params, searchParams }: { params: { id: string }; searchParams: { print?: string; dl?: string } }) {
  const p = await getPaper(params.id);
  if (!p) notFound();
  const lang = getLang(); const t = DICT[lang];
  const [related, uploader] = await Promise.all([getRelated(p.id), getUploader(p.id)]);
  const content = p.has_content ? await getPaperContent(p.id) : null;
  const url = p.file_path ? fileUrl(p.file_path) : null;
  // every other paper of this subject, newest first; when a year has more than one paper (MCQ booklet, written paper,
  // Term I, a stream…) the chip says which one
  const short = (v: string) => v.replace(/^Main exam\s*/i, "").replace(/^\((.*)\)$/, "$1").replace(/^Objective \(Booklet A\)$/i, "MCQ").replace(/^Subjective$/i, "Written").replace(/^Compartmental exam$/i, "Compartment").replace(/^Practical exam$/i, "Practical").trim();
  const perYear = related.reduce((m, r) => m.set(r.year, (m.get(r.year) || 0) + 1), new Map<number, number>());
  const years = [...related].sort((a, b) => b.year - a.year || a.variant.localeCompare(b.variant)).map((r) => ({ id: r.id, label: perYear.get(r.year)! > 1 || r.year === p.year ? `${r.year}${short(r.variant) ? ` · ${short(r.variant)}` : ""}` : String(r.year) }));
  const wa = `https://wa.me/?text=${encodeURIComponent(`${paperTitle(p)} question paper (free PDF): ${SITE.url}/paper/${p.id}`)}`;

  return (
    <main className="wrap">
      <nav className="crumb" aria-label="Breadcrumb">
        <Link href={`/papers?category=${p.category_id}`}>{loc(lang, p.category, p.category_hi)}</Link>›
        <Link href={`/papers?body=${p.body_id}`}>{bodyLabel(lang, p)}</Link>›
        <Link href={`/papers?program=${p.program_id}`}>{loc(lang, p.program, p.program_hi)}</Link>
      </nav>
      <div className="phead"><div><h1>{loc(lang, p.subject, p.subject_hi)} {p.year}</h1><p>{bodyProgram(p.body, loc(lang, p.program, p.program_hi))} · {p.variant}</p>
        {uploader && <p className="upby">{lang === "hi" ? `${uploader} ने शेयर किया` : `Shared by ${uploader}`}</p>}</div></div>
      <TrackView id={p.id} title={`${loc(lang, p.subject, p.subject_hi)} ${p.year}`} sub={`${bodyLabel(lang, p)} · ${p.variant}`} />
      <div className="pbody">
        {content ? (
          <div className="viewer has-doc"><PaperViews p={p} c={content} /></div>
        ) : url ? (
          <div className="viewer has-pdf">
            <PdfPages src={url} title={`${paperTitle(p)} question paper`} openLabel={lang === "hi" ? "मूल PDF खोलें" : "Open the original PDF"} />
          </div>
        ) : null}
        <aside className="aside">
          {url ? <a className="btn dl" href={`/api/download/${p.id}`} rel="nofollow"><IDl />{t.download}{p.file_size ? ` · ${fmtSize(p.file_size)}` : ""}</a>
            : <DownloadPdf id={p.id} name={slug(`${paperTitle(p)} ${p.variant}`)} label={<><IDl />{t.download}</>} auto={searchParams.dl === "1" || searchParams.print === "1"} />}
          <a className="btn wa" href={wa} target="_blank" rel="noopener"><IWa />{t.waB}</a>
          <SaveButton id={p.id} lang={lang} big />
          {donateOn() && <Link className="sp-nudge" href="/support">{lang === "hi" ? <>Rewind हमेशा फ़्री है। <b>इसे चलाने में मदद करें</b></> : <>Rewind is free for everyone. <b>Help keep it running</b></>}</Link>}
          <h3>{t.details}</h3>
          <dl className="dl-list">
            <dt>{t.exam}</dt><dd>{bodyLabel(lang, p)}</dd><dt>{t.level}</dt><dd>{loc(lang, p.program, p.program_hi)}</dd>
            <dt>{t.subject}</dt><dd>{loc(lang, p.subject, p.subject_hi)}{p.subject_code ? ` (${p.subject_code})` : ""}</dd>
            <dt>{t.year}</dt><dd>{p.year}</dd><dt>{t.session}</dt><dd>{p.variant}</dd><dt>{t.language}</dt><dd>{p.language}</dd>
          </dl>
          {years.length > 0 && <><h3>{t.other}</h3><div className="chips" style={{ flexWrap: "wrap" }}>{years.map((r) => <Link key={r.id} className="yc" href={`/paper/${r.id}`}>{r.label}</Link>)}</div></>}
        </aside>
      </div>
      {related.length > 0 && <section className="section"><div className="sec-head"><div><h2>{t.more}</h2></div></div>
        <div className="grid">{related.slice(0, 8).map((r, i) => <PaperCard key={r.id} p={r} i={i} lang={lang} />)}</div></section>}
    </main>
  );
}
