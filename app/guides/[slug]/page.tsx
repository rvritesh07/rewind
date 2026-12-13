import type { Metadata } from "next";
import { ldJson } from "@/lib/ld";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { InfoPage, Section } from "@/components/Info";
import { getGuide, sigOk, type Guide } from "@/lib/guides";
import { SITE } from "@/lib/site";

// One guide (lib/guides): published ones for everyone; a pending one only through Ritesh's preview link (?k=…), never indexed.
export const dynamic = "force-dynamic";
type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ k?: string }> };
async function load(props: P): Promise<{ g: Guide; preview: boolean } | null> {
  const [{ slug }, { k }] = await Promise.all([props.params, props.searchParams]);
  const g = await getGuide(slug).catch(() => null); if (!g || g.status === "skipped") return null;
  if (g.status === "published") return { g, preview: false };
  return sigOk(slug, "view", k) ? { g, preview: true } : null;
}
export async function generateMetadata(props: P): Promise<Metadata> {
  const r = await load(props); if (!r) return { title: "Not found" };
  return { title: r.g.title, description: r.g.description, alternates: { canonical: `/guides/${r.g.slug}` }, ...(r.preview ? { robots: { index: false, follow: false } } : {}), openGraph: { title: r.g.title, description: r.g.description, type: "article" } };
}
export default async function GuidePage(props: P) {
  const r = await load(props); if (!r) notFound();
  const { g, preview } = r; const d = g.data;
  const ld = [
    { "@context": "https://schema.org", "@type": "Article", headline: g.title, description: g.description, datePublished: g.published_at || g.created_at, dateModified: g.published_at || g.created_at, mainEntityOfPage: `${SITE.url}/guides/${g.slug}`, publisher: { "@type": "Organization", name: "Rewind", url: SITE.url } },
    ...(d.faq?.length ? [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: d.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }] : []),
  ];
  return (
    <InfoPage title={g.title} lead={d.intro} updated={(g.published_at || g.created_at).slice(0, 10)} help={false}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      {preview && <p className="gd-preview">Preview — not published yet. Use the Publish or Skip button in your notification.</p>}
      {d.stats?.length ? <ul className="info-stats">{d.stats.map((s) => <li key={s.label}><b>{s.n}</b><span>{s.label}</span></li>)}</ul> : null}
      {d.repeats?.length ? (
        <Section title="Questions asked more than once">
          <ol className="gd-rep">{d.repeats.map((q, i) => (
            <li key={i}>
              <p>{q.text}</p>
              <div className="gd-meta"><span className="gd-n">Asked {q.years.length > 1 ? `in ${q.years.length} years` : "again"}</span>{q.links.map((l) => <Link key={l.href} href={l.href} prefetch={false}>{l.label}</Link>)}</div>
            </li>))}
          </ol>
        </Section>) : null}
      {d.lists?.map((l) => (
        <Section key={l.title} title={l.title}>
          <ul className="gd-list">{l.items.map((x) => <li key={x.href}><Link href={x.href} prefetch={false}><b>{x.label}</b>{x.note && <small>{x.note}</small>}<i aria-hidden="true">→</i></Link></li>)}</ul>
        </Section>))}
      {d.more && <p className="gd-more"><Link className="btn" href={d.more.href}>{d.more.label} →</Link></p>}
      {d.faq?.length ? <Section title="Questions students ask"><dl className="info-rows">{d.faq.map((f) => <div key={f.q}><dt>{f.q}</dt><dd>{f.a}</dd></div>)}</dl></Section> : null}
      <p className="gd-foot">Made from the papers on Rewind. <Link href="/guides">More guides</Link></p>
    </InfoPage>
  );
}
