import Link from "@/components/Link";
import Doodle from "@/components/Doodle";
import { Tiles } from "@/components/Hero";
import { InfoPage, Section } from "@/components/Info";
import Scene from "@/components/Scene";
import { getFacetsPacked } from "@/lib/data";
import { unpackFacets } from "@/lib/facetPack";
import { FREE, REWARDS } from "@/lib/passRule";

export const metadata = { alternates: { canonical: "/about" }, title: "About", description: "Free previous year question papers for Indian students, built by Ritesh, a student." };

export default async function About() {
  // live numbers from the catalog (cached; no database read of its own)
  const f = await getFacetsPacked().then(unpackFacets).catch(() => []);
  const papers = f.reduce((a, x) => a + x.n, 0), boards = new Set(f.map((x) => x.body_id)).size, subjects = new Set(f.map((x) => x.subject_id)).size;
  const n = (x: number) => x.toLocaleString("en-IN");
  return (
    <InfoPage title="About Rewind" lead="Every previous year paper, free and in one place." art={<Scene d="maker" size={210} />}>
      <ol className="ab-story" aria-label="How Rewind started">
        <li><Scene d="night" size={220} later /><b>The night before an exam.</b><span>Going from one website to the next, looking for last year&apos;s paper.</span></li>
        <li><Scene d="maker" size={220} later /><b>So Ritesh built Rewind.</b><span>A student at St. Xavier&apos;s College, Maharo, Dumka.</span></li>
        <li><Scene d="juniors" size={220} later /><b>Now anyone can just read it.</b><span>School boards, entrance exams, universities and government jobs.</span></li>
      </ol>
      {papers > 0 && <ul className="info-stats">
        <li><b>{n(papers)}</b><span>papers</span></li>
        <li><b>{n(boards)}</b><span>boards and universities</span></li>
        <li><b>{n(subjects)}</b><span>subjects</span></li>
      </ul>}
      <Section title="What you get">
        <Tiles items={[
          { art: <Scene d="rub" size={124} later />, t: "Real papers", s: "The original from the board or university wherever it exists. Question papers only, never answers." },
          { art: <Doodle d="bag" size={124} />, t: "Free to read", s: "Read any paper without an account. Downloading needs one, and it's free too." },
          { art: <Doodle d="robot" size={124} />, t: "Revi, a study helper", s: REWARDS ? `Goes through a paper with you, question by question. ${FREE.revi} new papers a day are free.` : "Goes through a paper with you, question by question. Free with an account." },
        ]} />
      </Section>
      <Section title="Help it grow">
        <div className="info-actions">
          <Link className="main" href="/upload">Upload a paper</Link>
          <Link href="/request">Request a paper</Link>
          <Link href="/plus">Support Rewind</Link>
        </div>
      </Section>
    </InfoPage>
  );
}
