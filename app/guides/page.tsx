import BodyMark from "@/components/BodyMark";
import Link from "@/components/Link";
import Scene from "@/components/Scene";
import { InfoPage, Section } from "@/components/Info";
import { listGuides } from "@/lib/guides";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/guides" }, title: "Guides — repeated questions, university papers, exam seasons", description: "Guides made from real previous year papers: questions asked again and again, every paper of a university, and what to revise for the coming exams." };

// A guide's title and description are written for Google; here they become a short row: "JPSC", "249 papers, 2012–2025"
// (the texts come from lib/guideMaker; one that doesn't fit the pattern is shown whole).
const years = (t: string) => t.match(/, ([\d–-]+)$/)?.[1] || "";
const row = (g: G) => {
  const all = g.description.match(/^All ([\d,]+) (.+?) papers on Rewind/), again = g.description.match(/^(\d+) questions? /);
  const name = g.title.split(/ previous year question papers|: questions asked again/)[0], y = years(g.title);
  return { name, full: all?.[2], small: all ? [`${all[1]} papers`, y].filter(Boolean).join(", ") : again ? [`${again[1]} questions`, y].filter(Boolean).join(", ") : name === g.title ? "" : y };
};
type G = Awaited<ReturnType<typeof listGuides>>[number];
const KINDS = [["repeated", "Questions that came back"], ["season", "For the coming exams"], ["university", "Every paper, in one list"]] as const;

export default async function Guides() {
  const list = await listGuides().catch(() => []);
  return (
    <InfoPage title="Guides" lead="Questions that come back year after year, and every paper of a board or university in one list." art={<Scene d="boom" size={210} />} help={false}>
      {KINDS.map(([kind, title]) => { const of = list.filter((g) => g.kind === kind); return of.length > 0 && (
        <Section key={kind} title={title}>
          <ul className="gd-rows">{of.map((g) => { const r = row(g); return (
            <li key={g.slug}><Link href={`/guides/${g.slug}`}>
              {kind === "university" ? <span className="ic bm"><BodyMark short={r.name} full={r.full || r.name} size={30} /></span> : null}
              <span className="gd-rt"><b>{r.name}</b>{r.small && <small>{r.small}</small>}</span><i aria-hidden="true">→</i></Link></li>); })}</ul>
        </Section>); })}
      {!list.length && <p className="gd-foot">The first guides are on their way.</p>}
    </InfoPage>
  );
}
