import Link from "@/components/Link";
import { Cards, InfoPage, Mail, Section } from "@/components/Info";
import { getFacetsPacked } from "@/lib/data";
import { unpackFacets } from "@/lib/facetPack";
import { SITE } from "@/lib/site";
import { FREE, REWARDS } from "@/lib/passRule";

export const metadata = { alternates: { canonical: "/about" }, title: "About", description: "Free previous year question papers for Indian students, built by students." };

export default async function About() {
  // live numbers from the catalog (cached; no database read of its own)
  const f = await getFacetsPacked().then(unpackFacets).catch(() => []);
  const papers = f.reduce((a, x) => a + x.n, 0), boards = new Set(f.map((x) => x.body_id)).size, subjects = new Set(f.map((x) => x.subject_id)).size;
  const n = (x: number) => x.toLocaleString("en-IN");
  return (
    <InfoPage title="About Rewind" lead="Previous year question papers for Indian students — school boards, entrance exams, universities and government jobs — free, in one place.">
      {papers > 0 && <ul className="info-stats">
        <li><b>{n(papers)}</b><span>papers</span></li>
        <li><b>{n(boards)}</b><span>boards and universities</span></li>
        <li><b>{n(subjects)}</b><span>subjects</span></li>
      </ul>}
      <Section title="What makes it different">
        <Cards items={[
          { t: "Real papers", d: "The original paper from the board or university wherever it exists — question papers only, never answers." },
          { t: "Free to read", d: "No paywall: open and read any paper without an account. A free account is needed to download one, and keeps your saved papers on every device." },
          { t: "Revi", d: REWARDS ? `Our study helper answers any paper question by question. ${FREE.revi} new papers a day are free with an account.` : "Our study helper answers any paper question by question, free with an account." },
          { t: "Built by students", d: <>Made at St. Xavier&apos;s College, Maharo, Dumka, by students who were tired of hunting for papers the night before exams.</> },
        ]} />
      </Section>
      <Section title="Help it grow">
        <div className="info-actions">
          <Link className="main" href="/upload">Upload a paper</Link>
          <Link href="/papers">Find or request a paper</Link>
          <Link href="/leaderboard">Leaderboard</Link>
        </div>
      </Section>
      <Section title="Say hello"><p>Ideas, mistakes, anything: <Mail to={SITE.email} /> or the <Link href="/contact">contact page</Link>.</p></Section>
    </InfoPage>
  );
}
