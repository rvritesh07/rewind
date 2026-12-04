import Link from "@/components/Link";
import { InfoPage } from "@/components/Info";
import { listGuides } from "@/lib/guides";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/guides" }, title: "Guides — repeated questions, university papers, exam seasons", description: "Guides made from real previous year papers: questions asked again and again, every paper of a university, and what to revise for the coming exams." };

export default async function Guides() {
  const list = await listGuides().catch(() => []);
  return (
    <InfoPage title="Guides" lead="Made from the real papers on Rewind: the questions that come back year after year, every paper of a university, and what's there for the coming exams." help={false}>
      {list.length ? <ul className="gd-list">{list.map((g) => <li key={g.slug}><Link href={`/guides/${g.slug}`}><b>{g.title}</b><small>{g.description}</small><i aria-hidden="true">→</i></Link></li>)}</ul>
        : <p className="gd-foot">The first guides are on their way.</p>}
    </InfoPage>
  );
}
