import type { Metadata } from "next";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import Article, { headings } from "@/components/blog/Article";
import "@/components/blog/blog.css";
import BlogCards from "@/components/blog/Cards";
import Comments from "@/components/blog/Comments";
import Tools, { Counted } from "@/components/blog/Tools";
import { countsOf, draftPost, livePost, livePosts, voiceOf } from "@/lib/blog";
import { commentsOf } from "@/lib/comments";
import { postDate, postImage, readMins } from "@/lib/blogPost";
import { ldJson } from "@/lib/ld";
import { SITE } from "@/lib/site";
import { slug as anchor } from "@/lib/util";

// One article (Admin → Blog). Only shown once its time has come, or to someone who has the draft's own link (?draft=…).
export const dynamic = "force-dynamic";
type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ draft?: string }> };
const load = cache((slug: string, draft?: string) => (typeof draft === "string" ? draftPost(slug, draft) : livePost(slug)));
const GOOGLE_PIC = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//;
const abs = (p: string) => `${SITE.url}${postImage(p)}`;
export async function generateMetadata(props: P): Promise<Metadata> {
  const draft = (await props.searchParams).draft; const p = await load((await props.params).slug, draft).catch(() => null); if (!p ) return { title: "Not found", robots: { index: false } };
  // a draft's link shows its cover too, from the site it was copied on (the preview site has pictures the live one can't show yet)
  const cover = draft == null ? abs(p.image) : `https://${(await headers()).get("host")}${postImage(p.image)}`; const images = p.image ? [{ url: cover, width: 1200, height: 675, alt: p.alt }] : [];
  return { ...(draft == null ? {} : { robots: { index: false } }), title: p.seo_title || p.title, description: p.description, authors: [{ name: p.author }], alternates: { canonical: `/blog/${p.slug}` },
    openGraph: { siteName: SITE.name, locale: "en_IN", type: "article", title: p.title, description: p.description, publishedTime: p.publish_at, authors: [p.author], images }, twitter: { card: "summary_large_image", images: images.map((i) => i.url) } };
}
export default async function BlogPost(props: P) {
  const draft = (await props.searchParams).draft != null; const p = await load((await props.params).slug, (await props.searchParams).draft); if (!p) notFound(); // a failed read shows the site's error page, never "not found"
  const open = p.talk !== 0; const [latest, said, counts, voice] = await Promise.all([livePosts(4).catch(() => []), open && !draft ? commentsOf(p.slug).catch(() => []) : [], countsOf(p.slug), draft ? null : voiceOf(p.slug)]);
  const more = latest.filter((x) => x.slug !== p.slug).slice(0, 3);
  const url = `${SITE.url}/blog/${p.slug}`; const updated = p.updated_at > p.publish_at ? p.updated_at : p.publish_at;
  const parts = headings(p.body); const share = { title: p.title, text: p.title, url, wa: `*${p.title}*\n${url}` };
  const org = { "@type": "Organization", name: SITE.name, url: SITE.url };
  return (
    <main className="wrap rw-page">
      {draft ? <p className="bl-draft" role="note">This is a draft. Only people with this link can see it.</p> : <Counted slug={p.slug} />}
      {!draft && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson({ "@type": "BlogPosting", headline: p.title, description: p.description, image: abs(p.image), datePublished: p.publish_at, dateModified: updated, mainEntityOfPage: url, author: { "@type": "Person", name: p.author }, publisher: org, commentCount: said.length }) }} />}
      <article className="bl-art">
        <header>
          <span className="bl-crumb"><Link href="/blog">Blog</Link> · {p.topic}</span>
          <h1>{p.title}</h1><p>{p.description}</p>
          <div className="bl-by"><span className="bl-face" aria-hidden="true">{p.author.trim()[0]?.toUpperCase()}{p.photo && GOOGLE_PIC.test(p.photo) && <img src={p.photo} alt="" width={44} height={44} referrerPolicy="no-referrer" />}</span>
            <span><b>{p.author}</b><span className="bl-meta">{postDate(p.publish_at)}{postDate(updated) !== postDate(p.publish_at) ? ` · Updated ${postDate(updated)}` : ""} · {readMins(p.body)} min read</span></span></div>
        </header>
        {!draft && <Tools slug={p.slug} claps={counts.claps} said={open ? said.filter((c) => !c.held).length : null} data={share} voice={voice ? { secs: voice.secs, title: p.title, author: p.author, picture: postImage(p.image) } : undefined} />}
        {p.image && <img className="bl-hero" src={postImage(p.image)} alt={p.alt} width={1200} height={675} fetchPriority="high" />}
        {parts.length > 2 && <details className="bl-toc"><summary>On this page</summary><ol>{parts.map((h) => <li key={h}><a href={`#${anchor(h)}`}>{h}</a></li>)}</ol></details>}
        <Article text={p.body} />
        <footer className="bl-end"><p>{p.ai !== 0 && "Researched and written with AI help, with facts checked against the sources above."}{p.image.startsWith("/blog/") ? " The cover photo is made with AI; logos belong to their owners." : ""} Spotted a mistake? <Link href="/contact">Tell us</Link>.</p>
        </footer>
        {!draft && <Tools slug={p.slug} claps={counts.claps} said={open ? said.filter((c) => !c.held).length : null} data={share} />}
      </article>
      {open && !draft && <Comments key={p.slug} slug={p.slug} first={said} />}
      {more.length > 0 && <section className="bl-more"><h2>More to read</h2><BlogCards list={more} /></section>}
    </main>
  );
}
